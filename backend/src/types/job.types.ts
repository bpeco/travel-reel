export type JobStatus = 'processing' | 'completed' | 'failed';

export interface JobProgress {
  step: string;
  percent: number;
}

export interface JobResult {
  reelId: string;
  transcript: string;
}

export interface Job {
  id: string;
  status: JobStatus;
  progress?: JobProgress;
  result?: JobResult;
  error?: string;
  createdAt: Date;
}
