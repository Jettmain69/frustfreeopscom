export type WorkerStage = 'pending_qualification' | 'qualified';
/** The only rule other screens rely on; how a worker becomes qualified can change without touching this. */
export const isQualifiedWorker = (stage: string | null | undefined) => stage === 'qualified';
