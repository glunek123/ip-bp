import { reactive } from 'vue';
import type {
  CaseClosureResult,
  RecordCaseClosureInput,
} from '../../api/cases';
import type {
  ClosureSettlementUpdateResult,
  EarlyClosureResult,
  RecordEarlyClosureInput,
  UpdateClosureSettlementInput,
} from '../../api/case-closure-commands';
export type EarlyClosureRecovery = {
  caseId: string;
  actorKey: string;
  mode: 'early' | 'finish-closure' | 'finish-settlement';
  input: RecordEarlyClosureInput;
  closureInput?: RecordCaseClosureInput;
  closureDoneResult?: CaseClosureResult;
  settlementInput?: UpdateClosureSettlementInput;
  status: 'ready' | 'sending' | 'unknown' | 'confirmed' | 'rejected';
  result:
    | EarlyClosureResult
    | CaseClosureResult
    | ClosureSettlementUpdateResult
    | null;
  consumed: boolean;
};
const commands = new Map<string, EarlyClosureRecovery>();
const key = (actor: string, caseId: string) => JSON.stringify([actor, caseId]);
export function readEarlyClosureRecovery(actor: string, caseId: string) {
  return commands.get(key(actor, caseId)) ?? null;
}
export function retainEarlyClosureRecovery(
  actorKey: string,
  caseId: string,
  input: RecordEarlyClosureInput,
  extras?:
    | {
        mode: 'finish-closure';
        closureInput: RecordCaseClosureInput;
        settlementInput?: UpdateClosureSettlementInput;
      }
    | {
        mode: 'finish-settlement';
        settlementInput: UpdateClosureSettlementInput;
      },
) {
  const previous = readEarlyClosureRecovery(actorKey, caseId);
  if (previous && previous.status !== 'rejected') return previous;
  const state = reactive<EarlyClosureRecovery>({
    actorKey,
    caseId,
    mode: extras?.mode ?? 'early',
    input,
    ...(extras?.mode === 'finish-closure'
      ? {
          closureInput: extras.closureInput,
          ...(extras.settlementInput
            ? { settlementInput: extras.settlementInput }
            : {}),
        }
      : {}),
    ...(extras?.mode === 'finish-settlement'
      ? { settlementInput: extras.settlementInput }
      : {}),
    status: 'ready',
    result: null,
    consumed: false,
  });
  commands.set(key(actorKey, caseId), state);
  return state;
}
