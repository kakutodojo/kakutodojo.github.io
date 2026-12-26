import { msg } from '@lingui/core/macro'
import { errorAt, FIRST_PLAYBACK_LINE_NUMBER, getCommentDescription, getLoopCount, getOptionWeight, isComment, isControl, isLoop, isOption, PLAYBACK_KEYWORD } from './playback-config-lines'
import { DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION, DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './playback-config-types'
import type { ImportedMixupOption, ImportedPlayback, ImportedPlaybackBlock, ImportedSection, ImportedSequence, PlaybackLine } from './playback-config-types'
import { TranslatedError } from './translated-error'

const PLAYBACK_PARSE_ERROR = {
  UNEXPECTED_CONTROL_KEYWORD: msg({ id: 'playbackConfig.error.unexpectedKeyword' }),
  NESTED_MIXUP: msg({ id: 'playbackConfig.error.nestedMixup' }),
  NESTED_LOOP: msg({ id: 'playbackConfig.error.nestedLoop' }),
  EXPECTED_INPUT_ACTIONS: msg({ id: 'playbackConfig.error.missingActions' }),
  MISSING_END_LOOP: msg({ id: 'playbackConfig.error.missingEndloop' }),
  MISSING_MIXUP_OPTION: msg({ id: 'playbackConfig.error.emptyMixup' }),
}
const EMPTY_PLAYBACK_LINE: PlaybackLine = { number: FIRST_PLAYBACK_LINE_NUMBER, text: '' }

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
    throw new TranslatedError(msg({ id: 'playbackConfig.error.unexpectedEnd' }))
  }

  private appendDescription(currentDescription: string, trailingDescription: string | undefined) {
    return trailingDescription ? [currentDescription, trailingDescription].filter(Boolean).join('\n') : currentDescription
  }

  parse(): ImportedPlayback {
    const configLine = this.lines[0]
    if (!configLine) throw new TranslatedError(msg({ id: 'playbackConfig.error.emptyFile' }))
    const configPath = configLine.text
    if (isComment(configLine) || isControl(configLine)) errorAt(configLine, msg({ id: 'playbackConfig.error.missingConfigPath' }))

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
        sections.push({ loops: DEFAULT_PLAYBACK_LOOP_COUNT, description: '', blocks: [this.readMixup(description)] })
      } else {
        if (isControl(line)) errorAt(line, PLAYBACK_PARSE_ERROR.UNEXPECTED_CONTROL_KEYWORD)
        sections.push({ loops: DEFAULT_PLAYBACK_LOOP_COUNT, description: '', blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: this.readSimpleSequence(description, { stopAtStartMix: true, stopAtLoop: true, stopAtComment: true }) }] })
      }
      description = undefined
    }

    if (description) {
      const sequence = { description, source: '', loops: DEFAULT_PLAYBACK_LOOP_COUNT }
      sections.push({ loops: DEFAULT_PLAYBACK_LOOP_COUNT, description: '', blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence }] })
    }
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
      if (line.text === PLAYBACK_KEYWORD.startMix) errorAt(line, PLAYBACK_PARSE_ERROR.NESTED_MIXUP)
      if (isLoop(line)) errorAt(line, PLAYBACK_PARSE_ERROR.NESTED_LOOP)
      if (isControl(line)) errorAt(line, PLAYBACK_PARSE_ERROR.UNEXPECTED_CONTROL_KEYWORD)

      actions.push(line.text)
      this.index += 1
    }

    return { actions, description: descriptions.join('\n') || undefined }
  }

  private readSimpleSequence(description: string | undefined, options: ReadActionOptions = {}): ImportedSequence {
    const { actions, description: inlineDescription } = this.readActionLines(options)
    if (actions.length === 0) errorAt(this.lines[this.index] ?? this.lines.at(-1) ?? EMPTY_PLAYBACK_LINE, PLAYBACK_PARSE_ERROR.EXPECTED_INPUT_ACTIONS)
    return { description: description || inlineDescription || DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION, source: actions.join('\n'), loops: DEFAULT_PLAYBACK_LOOP_COUNT }
  }

  private readSequenceLoop(description: string | undefined, weight: number): ImportedMixupOption {
    const loopLine = this.currentLine()
    const loops = getLoopCount(loopLine)
    this.index += 1
    const sequence = this.readSimpleSequence(description, { stopAtEndLoop: true })
    if (this.lines[this.index]?.text !== PLAYBACK_KEYWORD.endLoop) errorAt(loopLine, PLAYBACK_PARSE_ERROR.MISSING_END_LOOP)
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
        if (options.length === 0) errorAt(startLine, PLAYBACK_PARSE_ERROR.MISSING_MIXUP_OPTION)
        const lastOption = options.at(-1)
        if (lastOption) lastOption.sequence.description = this.appendDescription(lastOption.sequence.description, optionDescription)
        if (options.length === 1) {
          const [option] = options
          if (!option) errorAt(startLine, PLAYBACK_PARSE_ERROR.MISSING_MIXUP_OPTION)
          return { kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { ...option.sequence, description: description || option.sequence.description } }
        }
        return { kind: PLAYBACK_BLOCK_KIND.mixup, description: description ?? '', options }
      }
      if (line.text === PLAYBACK_KEYWORD.startMix) errorAt(line, PLAYBACK_PARSE_ERROR.NESTED_MIXUP)
      if (!isOption(line)) errorAt(line, msg({ id: 'playbackConfig.error.missingOptionOrEndmix' }))

      const weight = getOptionWeight(line)
      this.index += 1
      options.push(isLoop(this.currentLine())
        ? this.readSequenceLoop(optionDescription, weight)
        : { weight, sequence: this.readSimpleSequence(optionDescription) })
      optionDescription = undefined
    }

    errorAt(startLine, msg({ id: 'playbackConfig.error.missingEndmix' }))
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
        if (isLoop(line)) errorAt(line, PLAYBACK_PARSE_ERROR.NESTED_LOOP)
        if (isControl(line)) errorAt(line, PLAYBACK_PARSE_ERROR.UNEXPECTED_CONTROL_KEYWORD)
        blocks.push({ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: this.readSimpleSequence(blockDescription, { stopAtEndLoop: true, stopAtStartMix: true, stopAtComment: true }) })
      }
      blockDescription = undefined
    }

    if (blocks.length === 0) errorAt(loopLine, PLAYBACK_PARSE_ERROR.EXPECTED_INPUT_ACTIONS)
    if (blockDescription) blocks.push({ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: { description: blockDescription, source: '', loops: DEFAULT_PLAYBACK_LOOP_COUNT } })
    if (this.lines[this.index]?.text !== PLAYBACK_KEYWORD.endLoop) errorAt(loopLine, PLAYBACK_PARSE_ERROR.MISSING_END_LOOP)
    this.index += 1
    return { loops, description: description ?? '', blocks }
  }
}
