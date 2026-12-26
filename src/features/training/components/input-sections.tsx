import { Trans, useLingui } from '@lingui/react'
import { PLAYBACK_EDITOR_ACTION, reducePlaybackSections } from '../section-updates'
import type { SectionsChange } from '../use-playback-sections'
import type { InputSection } from '../types'
import { SectionEditor } from './section-editor'

type InputSectionsProps = {
  sections: InputSection[]
  onSectionsChange: SectionsChange
}

export function InputSections({ sections, onSectionsChange }: InputSectionsProps) {
  const { i18n } = useLingui()
  return (
    <section className="section-list" aria-label={i18n.t('training.section.listTitle')}>
      {sections.map((section, sectionIndex) => <SectionEditor key={section.id} section={section} sectionIndex={sectionIndex} sectionCount={sections.length} onSectionsChange={onSectionsChange} />)}
      <button className="add-section" type="button" onClick={() => onSectionsChange((current) => reducePlaybackSections(current, { type: PLAYBACK_EDITOR_ACTION.addSection }))}><Trans id="training.section.add" /></button>
    </section>
  )
}
