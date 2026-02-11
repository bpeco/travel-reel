import { JobService } from '../../src/services/job.service';

describe('JobService', () => {
  let service: JobService;

  beforeEach(() => {
    service = new JobService();
  });

  afterEach(() => {
    service.destroy();
  });

  describe('createJob', () => {
    it('should create a job with processing status', () => {
      const job = service.createJob();

      expect(job.id).toBeDefined();
      expect(job.status).toBe('processing');
      expect(job.progress).toEqual({ step: 'Starting...', percent: 0 });
      expect(job.createdAt).toBeInstanceOf(Date);
    });

    it('should assign unique IDs to each job', () => {
      const job1 = service.createJob();
      const job2 = service.createJob();

      expect(job1.id).not.toBe(job2.id);
    });

    it('should increment size for each created job', () => {
      expect(service.size).toBe(0);
      service.createJob();
      expect(service.size).toBe(1);
      service.createJob();
      expect(service.size).toBe(2);
    });
  });

  describe('getJob', () => {
    it('should return the job by ID', () => {
      const created = service.createJob();
      const fetched = service.getJob(created.id);

      expect(fetched).toBeDefined();
      expect(fetched!.id).toBe(created.id);
    });

    it('should return undefined for unknown ID', () => {
      const result = service.getJob('nonexistent-id');
      expect(result).toBeUndefined();
    });
  });

  describe('updateProgress', () => {
    it('should update the progress of a processing job', () => {
      const job = service.createJob();
      service.updateProgress(job.id, { step: 'Downloading...', percent: 30 });

      const updated = service.getJob(job.id);
      expect(updated!.progress).toEqual({
        step: 'Downloading...',
        percent: 30,
      });
    });

    it('should not update progress if job is completed', () => {
      const job = service.createJob();
      service.completeJob(job.id, {
        reelId: 'reel-1',
        transcript: 'test',
        reelType: 'single-day',
      });

      service.updateProgress(job.id, { step: 'Late update', percent: 50 });

      const updated = service.getJob(job.id);
      expect(updated!.progress).toEqual({ step: 'Done', percent: 100 });
    });

    it('should not update progress if job is failed', () => {
      const job = service.createJob();
      service.failJob(job.id, 'Something broke');

      service.updateProgress(job.id, { step: 'Late update', percent: 50 });

      const updated = service.getJob(job.id);
      expect(updated!.progress).toBeUndefined();
    });
  });

  describe('completeJob', () => {
    it('should mark job as completed with result', () => {
      const job = service.createJob();
      service.completeJob(job.id, {
        reelId: 'reel-123',
        transcript: 'Visit the Eiffel Tower in Paris',
        reelType: 'single-day',
      });

      const completed = service.getJob(job.id);
      expect(completed!.status).toBe('completed');
      expect(completed!.result).toEqual({
        reelId: 'reel-123',
        transcript: 'Visit the Eiffel Tower in Paris',
        reelType: 'single-day',
      });
      expect(completed!.progress).toEqual({ step: 'Done', percent: 100 });
    });
  });

  describe('failJob', () => {
    it('should mark job as failed with error message', () => {
      const job = service.createJob();
      service.failJob(job.id, 'Download failed');

      const failed = service.getJob(job.id);
      expect(failed!.status).toBe('failed');
      expect(failed!.error).toBe('Download failed');
      expect(failed!.progress).toBeUndefined();
    });
  });

  describe('destroy', () => {
    it('should clear all jobs', () => {
      service.createJob();
      service.createJob();
      expect(service.size).toBe(2);

      service.destroy();
      expect(service.size).toBe(0);
    });
  });
});
