export async function orElse<T>(read: Promise<T>, fallback: T): Promise<T> {
  try {
    return await read;
  } catch {
    return fallback;
  }
}

export async function quietly(write: Promise<void>, onFailure?: () => void): Promise<void> {
  try {
    await write;
  } catch {
    onFailure?.();
  }
}
