import { v4 as uuidv4 } from 'uuid';
import { Job, JobProgress, JobResult } from '../types/job.types';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour
const JOB_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

class JobService {
  private jobs = new Map<string, Job>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startCleanup();
  }

  createJob(): Job {
    const job: Job = {
      id: uuidv4(),
      status: 'processing',
      progress: { step: 'Starting...', percent: 0 },
      createdAt: new Date(),
    };
    this.jobs.set(job.id, job);
    return job;
  }

  getJob(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  updateProgress(id: string, progress: JobProgress): void {
    const job = this.jobs.get(id);
    if (job && job.status === 'processing') {
      job.progress = progress;
    }
  }

  completeJob(id: string, result: JobResult): void {
    const job = this.jobs.get(id);
    if (job) {
      job.status = 'completed';
      job.result = result;
      job.progress = { step: 'Done', percent: 100 };
    }
  }

  failJob(id: string, error: string): void {
    const job = this.jobs.get(id);
    if (job) {
      job.status = 'failed';
      job.error = error;
      job.progress = undefined;
    }
  }

  private startCleanup(): void {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [id, job] of this.jobs) {
        if (now - job.createdAt.getTime() > JOB_TTL_MS) {
          this.jobs.delete(id);
        }
      }
    }, CLEANUP_INTERVAL_MS);

    // Don't prevent process exit
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  /** Stop cleanup timer and clear all jobs (for testing) */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
    this.jobs.clear();
  }

  /** Get total job count (for testing/monitoring) */
  get size(): number {
    return this.jobs.size;
  }
}

export const jobService = new JobService();
export { JobService };
