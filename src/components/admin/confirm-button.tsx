"use client";

import { Button, type ButtonProps } from "@/components/ui/button";

/** Submit button that asks for confirmation first (for permanent or public-facing changes). */
export function ConfirmButton({ confirm, ...props }: ButtonProps & { confirm: string }) {
  return (
    <Button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(confirm)) event.preventDefault();
      }}
    />
  );
}
