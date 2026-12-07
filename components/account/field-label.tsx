type FieldLabelProps = {
  htmlFor: string;
  children: React.ReactNode;
  optional?: boolean;
};

export function FieldLabel({ htmlFor, children, optional = false }: FieldLabelProps) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-bold text-[#1d2928]">
      {children}
      {optional && <span className="ml-2 text-xs font-normal text-[#718078]">Optional</span>}
    </label>
  );
}
