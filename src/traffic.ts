// Counts the deliveries each app version is working on right now.
//
// During a switch, the old version keeps running until every delivery it already
// accepted has been answered ("draining"). Only then is it stopped. This is how
// no delivery is dropped during a change: new deliveries go to the new version,
// and old ones finish where they started.

export class Traffic {
  private busy = new Map<string, number>(); // "product/version" -> deliveries in progress
  private waiters = new Map<string, (() => void)[]>();

  // Call when a delivery is sent to a version; call the returned function when it is answered.
  begin(productId: string, version: string): () => void {
    const key = `${productId}/${version}`;
    this.busy.set(key, (this.busy.get(key) ?? 0) + 1);
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      const left = (this.busy.get(key) ?? 1) - 1;
      this.busy.set(key, left);
      if (left === 0) for (const wake of this.waiters.get(key) ?? []) wake();
    };
  }

  inProgress(productId: string, version: string): number {
    return this.busy.get(`${productId}/${version}`) ?? 0;
  }

  // Resolves once the version has no delivery in progress, or after maxMs (true if drained).
  async drained(productId: string, version: string, maxMs: number): Promise<boolean> {
    const key = `${productId}/${version}`;
    if ((this.busy.get(key) ?? 0) === 0) return true;
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), maxMs);
      const list = this.waiters.get(key) ?? [];
      list.push(() => {
        clearTimeout(timer);
        resolve(true);
      });
      this.waiters.set(key, list);
    });
  }
}
