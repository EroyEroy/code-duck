import { create } from 'zustand'
import { initialState, reduce, type CompanionMachineState } from '@shared/companion/machine'
import type { InputBatch } from '@shared/ipc'

interface CompanionStore {
  machine: CompanionMachineState
  applyBatch: (batch: InputBatch) => void
  tick: (now: number) => void
}

export const useCompanionStore = create<CompanionStore>((set) => ({
  machine: initialState(Date.now()),
  applyBatch: (batch) => set((s) => ({ machine: reduce(s.machine, { type: 'input', batch }) })),
  tick: (now) => set((s) => ({ machine: reduce(s.machine, { type: 'tick', now }) }))
}))
