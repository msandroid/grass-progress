export function mixChannels(channels: number[]): number {
  return channels.reduce((a, b) => a + b, 0);
}
