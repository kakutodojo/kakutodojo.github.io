import { PLAYBACK_EDITOR_ACTION, reducePlaybackSections } from '../section-updates'
import type { SectionsChange } from '../use-playback-sections'
import type { InputSection } from '../types'
import { SectionEditor } from './section-editor'

type InputSectionsProps = {
  sections: InputSection[]
  onSectionsChange: SectionsChange
}

export function InputSections({ sections, onSectionsChange }: InputSectionsProps) {
  return (
    <section className="section-list" aria-label="Input sections">
      {sections.map((section, sectionIndex) => <SectionEditor key={section.id} section={section} sectionIndex={sectionIndex} sectionCount={sections.length} onSectionsChange={onSectionsChange} />)}
      <button className="add-section" type="button" onClick={() => onSectionsChange((current) => reducePlaybackSections(current, { type: PLAYBACK_EDITOR_ACTION.addSection }))}>+ Add section</button>
    </section>
  )
}
