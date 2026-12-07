type InlineFieldErrorProps = {
  id: string;
  message?: string;
};

export function InlineFieldError({ id, message }: InlineFieldErrorProps) {
  if (!message) return null;

  return (
    <p id={id} role="alert" className="mt-2 text-xs font-semibold leading-5 text-[#a34637]">
      {message}
    </p>
  );
}
