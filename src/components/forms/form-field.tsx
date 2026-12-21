"use client";

import { useTranslations } from "next-intl";
import type * as React from "react";

import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Common = {
  name: string;
  label: string;
  hint?: string;
  /** i18n key of the validation error, if any. */
  error?: string;
  optional?: boolean;
  /** Prefix for element ids when several forms with the same field names share a page. */
  idPrefix?: string;
};

const fieldId = (name: string, idPrefix?: string) => (idPrefix ? `${idPrefix}-${name}` : name);

function Messages({ name, hint, error }: { name: string; hint?: string; error?: string }) {
  const t = useTranslations();
  return (
    <>
      {hint && (
        <p id={`${name}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="mt-1.5 text-sm font-medium text-danger-foreground">
          {t(error as never)}
        </p>
      )}
    </>
  );
}

function describedBy(name: string, hint?: string, error?: string): string | undefined {
  return [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ") || undefined;
}

function FieldLabel({
  name,
  label,
  optional,
}: {
  name: string;
  label: string;
  optional?: boolean;
}) {
  const t = useTranslations("common");
  return (
    <Label htmlFor={name}>
      {label}
      {optional && <span className="font-normal text-muted-foreground"> ({t("optional")})</span>}
    </Label>
  );
}

export function TextField({
  name,
  label,
  hint,
  error,
  optional,
  idPrefix,
  ...input
}: Common & Omit<React.ComponentProps<"input">, "name">) {
  const id = fieldId(name, idPrefix);
  return (
    <div>
      <FieldLabel name={id} label={label} optional={optional} />
      <Input
        id={id}
        name={name}
        required={!optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...input}
      />
      <Messages name={id} hint={hint} error={error} />
    </div>
  );
}

export function TextAreaField({
  name,
  label,
  hint,
  error,
  optional,
  idPrefix,
  ...input
}: Common & Omit<React.ComponentProps<"textarea">, "name">) {
  const id = fieldId(name, idPrefix);
  return (
    <div>
      <FieldLabel name={id} label={label} optional={optional} />
      <Textarea
        id={id}
        name={name}
        required={!optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...input}
      />
      <Messages name={id} hint={hint} error={error} />
    </div>
  );
}

export function SelectField({
  name,
  label,
  hint,
  error,
  optional,
  idPrefix,
  options,
  ...select
}: Common &
  Omit<React.ComponentProps<"select">, "name"> & { options: { value: string; label: string }[] }) {
  const id = fieldId(name, idPrefix);
  return (
    <div>
      <FieldLabel name={id} label={label} optional={optional} />
      <Select
        id={id}
        name={name}
        required={!optional}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...select}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      <Messages name={id} hint={hint} error={error} />
    </div>
  );
}

export function CheckboxField({
  name,
  label,
  error,
  defaultChecked,
  idPrefix,
}: {
  name: string;
  idPrefix?: string;
  label: React.ReactNode;
  error?: string;
  defaultChecked?: boolean;
}) {
  const id = fieldId(name, idPrefix);
  return (
    <div>
      <div className="flex items-start gap-3">
        <input
          id={id}
          name={name}
          type="checkbox"
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-1 size-5 shrink-0 accent-primary"
        />
        <label htmlFor={id} className="text-sm">
          {label}
        </label>
      </div>
      <Messages name={id} error={error} />
    </div>
  );
}
