import type { Rules } from './input.js'
export interface GroupOrdering {
  addMember(ownerId: string, groupId: string, memberId: string): Promise<void>
  restrictionsFor(groupId: string, ownerId: string): Promise<Rules>
}
export interface VoiceInput {
  transcribe(userId: string, recording: ReadableStream<Uint8Array>, language: string): Promise<string>
}
export interface ContextualRanking {
  rank(userId: string, eligibleDishIds: string[], at: Date): Promise<string[]>
}
