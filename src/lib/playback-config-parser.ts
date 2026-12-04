import { errorAt, getCommentDescription, getLoopCount, getOptionWeight, isComment, isControl, isLoop, isOption, PLAYBACK_KEYWORD } from './playback-config-lines'
import { DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION } from './playback-config-types'
import type { ImportedMixupOption, ImportedPlayback, ImportedPlaybackBlock, ImportedSection, ImportedSequence, PlaybackLine } from './playback-config-types'

const UNEXPECTED_CONTROL_KEYWORD_ERROR = 'Unexpected control keyword.'

type ReadActionOptions = {
  stopAtEndLoop?: boolean
  stopAtStartMix?: boolean
  stopAtLoop?: boolean
  stopAtComment?: boolean
}

export class PlaybackConfigParser {
  private index = 1

  constructor(private readonly lines: PlaybackLine[]) {}

  private currentLine() {
    const line = this.lines[this.index]
    if (line) return line
    throw new Error('Unexpected end of playback.')
  }

  private appendDescription(currentDescription: string, trailingDescription: string | undefined) {
    return trailingDescription ? [currentDescription, trailingDescription].filter(Boolean).join('\n') : currentDescription
  }

  parse(): ImportedPlayback {
    const configLine = this.lines[0]
    if (!configLine) throw new Error('Playback is empty.')
    const configPath = configLine.text
    if (isComment(configLine) || isControl(configLine)) errorAt(configLine, 'Expected a config path as the first line.')

    const sections: ImportedSection[] = []
    let description: string | undefined

    while (this.index < this.lines.length) {
      if (isComment(this.currentLine())) {
        description = this.readComments()
        continue
      }

      const line = this.currentLine()
      if (isLoop(line)) {
        sections.push(this.readLoopSection(line, description))
      } else if (line.text === PLAYBACK_KEYWORD.startMix) {
        sections.push({ loops: 1, description: '', blocks: [this.readMixup(description)] })
      } else {
        if (isControl(line)) errorAt(line, UNEXPECTED_CONTROL_KEYWORD_ERROR)
        sections.push({ loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: this.readSimpleSequence(description, { stopAtStartMix: true, stopAtLoop: true, stopAtComment: true }) }] })
      }
      description = undefined
    }

    if (description) sections.push({ loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: { description, source: '', loops: 1 } }] })
    return { configPath, sections }
  }

  private readComments() {
    const descriptions: string[] = []
    while (this.index < this.lines.length && isComment(this.currentLine())) {
      const description = getCommentDescription(this.currentLine())
      if (description) descriptions.push(description)
      this.index += 1
    }
    return descriptions.length > 0 ? descriptions.join('\n') : undefined
  }

  // Comments before an option belong to that option.
  private isOptionCommentAt(index: number) {
    let lineIndex = index
    while (isComment(this.lines[lineIndex])) lineIndex += 1
    return isOption(this.lines[lineIndex])
  }

  private readActionLines({ stopAtEndLoop = false, stopAtStartMix = false, stopAtLoop = false, stopAtComment = false }: ReadActionOptions = {}) {
    const actions: string[] = []
    const descriptions: string[] = []

    while (this.index < this.lines.length) {
      const line = this.currentLine()
      if (isComment(line)) {
        if (stopAtComment || this.isOptionCommentAt(this.index)) break
        const description = getCommentDescription(line)
        if (description) descriptions.push(description)
        this.index += 1
        continue
      }
      if ((stopAtEndLoop && line.text === PLAYBACK_KEYWORD.endLoop) || line.text === PLAYBACK_KEYWORD.endMix || isOption(line)) break
      if ((stopAtStartMix && line.text === PLAYBACK_KEYWORD.startMix) || (stopAtLoop && isLoop(line))) break
      if (line.text === PLAYBACK_KEYWORD.startMix) errorAt(line, 'Nested mixups are not supported.')
      if (isLoop(line)) errorAt(line, 'Nested loops are not supported.')
      if (isControl(line)) errorAt(line, UNEXPECTED_CONTROL_KEYWORD_ERROR)

      actions.push(line.text)
      this.index += 1
    }

    return { actions, description: descriptions.join('\n') || undefined }
  }

  private readSimpleSequence(description: string | undefined, options: ReadActionOptions = {}): ImportedSequence {
    const { actions, description: inlineDescription } = this.readActionLines(options)
    if (actions.length === 0) errorAt(this.lines[this.index] ?? this.lines.at(-1) ?? { number: 1, text: '' }, 'Expected one or more input actions.')
    return { description: description || inlineDescription || DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION, source: actions.join('\n'), loops: 1 }
  }

  private readSequenceLoop(description: string | undefined, weight: number): ImportedMixupOption {
    const loopLine = this.currentLine()
    const loops = getLoopCount(loopLine)
    this.index += 1
    const sequence = this.readSimpleSequence(description, { stopAtEndLoop: true })
    if (this.lines[this.index]?.text !== PLAYBACK_KEYWORD.endLoop) errorAt(loopLine, 'Missing endloop.')
    this.index += 1
    return { weight, sequence: { ...sequence, loops } }
  }

  private readMixup(description: string | undefined): ImportedPlaybackBlock {
    const startLine = this.currentLine()
    this.index += 1
    const options: ImportedMixupOption[] = []
    let optionDescription: string | undefined

    while (this.index < this.lines.length) {
      if (isComment(this.currentLine())) {
        optionDescription = this.readComments()
        continue
      }

      const line = this.currentLine()
      if (line.text === PLAYBACK_KEYWORD.endMix) {
        this.index += 1
        if (options.length === 0) errorAt(startLine, 'A mixup needs at least one option.')
        const lastOption = options.at(-1)
        if (lastOption) lastOption.sequence.description = this.appendDescription(lastOption.sequence.description, optionDescription)
        if (options.length === 1) {
          const [option] = options
          if (!option) errorAt(startLine, 'A mixup needs at least one option.')
          return { kind: 'sequence', sequence: { ...option.sequence, description: description || option.sequence.description } }
        }
        return { kind: 'mixup', description: description ?? '', options }
      }
      if (line.text === PLAYBACK_KEYWORD.startMix) errorAt(line, 'Nested mixups are not supported.')
      if (!isOption(line)) errorAt(line, 'Expected an option or endmix.')

      const weight = getOptionWeight(line)
      this.index += 1
      options.push(isLoop(this.currentLine())
        ? this.readSequenceLoop(optionDescription, weight)
        : { weight, sequence: this.readSimpleSequence(optionDescription) })
      optionDescription = undefined
    }

    errorAt(startLine, 'Missing endmix.')
  }

  private readLoopSection(loopLine: PlaybackLine, description: string | undefined): ImportedSection {
    const loops = getLoopCount(loopLine)
    this.index += 1
    const blocks: ImportedPlaybackBlock[] = []
    let blockDescription: string | undefined

    while (this.index < this.lines.length && this.lines[this.index]?.text !== PLAYBACK_KEYWORD.endLoop) {
      if (isComment(this.currentLine())) {
        blockDescription = this.readComments()
        continue
      }

      const line = this.currentLine()
      if (line.text === PLAYBACK_KEYWORD.startMix) {
        blocks.push(this.readMixup(blockDescription))
      } else {
        if (isLoop(line)) errorAt(line, 'Nested loops are not supported.')
        if (isControl(line)) errorAt(line, UNEXPECTED_CONTROL_KEYWORD_ERROR)
        blocks.push({ kind: 'sequence', sequence: this.readSimpleSequence(blockDescription, { stopAtEndLoop: true, stopAtStartMix: true, stopAtComment: true }) })
      }
      blockDescription = undefined
    }

    if (blocks.length === 0) errorAt(loopLine, 'Expected one or more input actions.')
    if (blockDescription) blocks.push({ kind: 'sequence', sequence: { description: blockDescription, source: '', loops: 1 } })
    if (this.lines[this.index]?.text !== PLAYBACK_KEYWORD.endLoop) errorAt(loopLine, 'Missing endloop.')
    this.index += 1
    return { loops, description: description ?? '', blocks }
  }
}
