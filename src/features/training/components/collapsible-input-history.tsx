import { InputHistory, type InputHistoryProps } from './input-history'
import { CollapsiblePanel } from './collapsible-panel'

export function CollapsibleInputHistory(props: InputHistoryProps) {
  return <CollapsiblePanel className="collapsible-input-history" summary="Input history">
    {(isOpen) => isOpen && <InputHistory {...props} showHeading={false} />}
  </CollapsiblePanel>
}
