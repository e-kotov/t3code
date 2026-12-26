/** Remove the unique file even if its write finishes after the viewer closes. */
export function openWrappedTemporaryFile(input: {
  readonly write: () => Promise<void>;
  readonly remove: () => Promise<void>;
  readonly ready: () => void;
  readonly failed?: () => void;
}): () => void {
  let active = true;
  const remove = () => input.remove().catch(() => undefined);
  const write = input.write();
  void write.then(
    () => {
      if (active) input.ready();
    },
    () => {
      void remove();
      if (active) input.failed?.();
    },
  );
  return () => {
    active = false;
    void write.then(remove, remove);
  };
}
