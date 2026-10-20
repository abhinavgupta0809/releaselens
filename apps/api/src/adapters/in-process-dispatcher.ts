import type { JobDispatcher, JobHandler } from '../ports';

// Exactly one job runs at a time; the rest wait in FIFO order.
export class InProcessDispatcher implements JobDispatcher {
  private readonly queue: string[] = [];
  private running: { runId: string; controller: AbortController } | null = null;

  constructor(private readonly handler: JobHandler) {}

  async enqueue(runId: string): Promise<void> {
    this.queue.push(runId);
    this.pump();
  }

  async cancel(runId: string): Promise<'aborted' | 'dequeued' | 'not_found'> {
    if (this.running?.runId === runId) {
      this.running.controller.abort();
      return 'aborted';
    }
    const index = this.queue.indexOf(runId);
    if (index === -1) return 'not_found';
    this.queue.splice(index, 1);
    return 'dequeued';
  }

  private pump(): void {
    if (this.running) return;
    const runId = this.queue.shift();
    if (!runId) return;
    const controller = new AbortController();
    this.running = { runId, controller };
    this.handler(runId, controller.signal)
      .catch((err) => console.error(`job ${runId} failed outside its own error handling`, err))
      .finally(() => {
        this.running = null;
        this.pump();
      });
  }
}
