export type IncomingMessage = { id: string; createdAt: string };

export class IncomingMessageTracker {
  private initialized = false;
  private latest = 0;
  private ids = new Set<string>();

  update(messages: IncomingMessage[]) {
    return this.takeNew(messages).length > 0;
  }

  takeNew<T extends IncomingMessage>(messages: T[]): T[] {
    const fresh =
      this.initialized ? messages.filter(
        (message) =>
          Date.parse(message.createdAt) >= this.latest &&
          !this.ids.has(message.id),
      ) : [];
    this.initialized = true;
    this.latest = Math.max(
      this.latest,
      ...messages.map((message) => Date.parse(message.createdAt)),
    );
    for (const message of messages)
      if (Date.parse(message.createdAt) >= this.latest)
        this.ids.add(message.id);
    if (this.ids.size > 500)
      this.ids = new Set(messages.map((message) => message.id));
    return fresh;
  }
}
