"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { FormStatus } from "@/components/forms/error-summary";
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { type FormState, initialFormState } from "@/lib/form-state";
import { HOME_SECTIONS } from "@/lib/settings";
import {
  saveHomepageAction,
  saveSiteSettingsAction,
  saveUploadSettingsAction,
} from "@/server/actions/settings";

type Values = Record<string, string>;
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** Form state plus helpers that prefer the echoed values after a failed save. */
function useSettingsForm(action: Action, initial: Values) {
  const [state, formAction] = useActionState(action, initialFormState);
  const failed = state.status === "error";
  return {
    state,
    formAction,
    v: (name: string) => (failed ? (state.values?.[name] ?? "") : (initial[name] ?? "")),
    checked: (name: string) => (failed ? state.values?.[name] === "on" : initial[name] === "on"),
    e: (name: string) => state.fieldErrors?.[name],
  };
}

function Fieldset({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-5 rounded-xl border border-border p-5">
      <legend className="px-1 text-lg font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

export function SiteSettingsForm({ initial }: { initial: Values }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("common");
  const { state, formAction, v, checked, e } = useSettingsForm(saveSiteSettingsAction, initial);
  const text = (
    name: string,
    opts: { optional?: boolean; hint?: string; type?: string; max?: number } = {},
  ) => (
    <TextField
      name={name}
      label={t(`fields.${name}` as never)}
      hint={opts.hint}
      optional={opts.optional}
      type={opts.type}
      maxLength={opts.max}
      defaultValue={v(name)}
      error={e(name)}
    />
  );
  return (
    <form action={formAction} className="max-w-3xl space-y-8" noValidate>
      <FormStatus
        state={state}
        labels={Object.fromEntries(Object.keys(initial).map((k) => [k, t(`fields.${k}` as never)]))}
      />
      <Fieldset legend={t("siteLegend")}>
        {text("name", { max: 60 })}
        {text("tagline", { max: 160 })}
        <TextAreaField
          name="seoDefaultDescription"
          label={t("fields.seoDefaultDescription")}
          rows={3}
          maxLength={300}
          defaultValue={v("seoDefaultDescription")}
          error={e("seoDefaultDescription")}
        />
      </Fieldset>
      <Fieldset legend={t("contactLegend")}>
        {text("contactEmail", { type: "email" })}
        {text("contactPhone", { optional: true, max: 40 })}
        {text("organisation", { optional: true, max: 120 })}
        {text("address", { optional: true, max: 200 })}
      </Fieldset>
      <Fieldset legend={t("linksLegend")}>
        <TextAreaField
          name="socialLinks"
          label={t("fields.socialLinks")}
          hint={t("linksHint")}
          optional
          rows={3}
          defaultValue={v("socialLinks")}
          error={e("socialLinks")}
        />
        <TextAreaField
          name="footerLinks"
          label={t("fields.footerLinks")}
          hint={t("footerLinksHint")}
          optional
          rows={3}
          defaultValue={v("footerLinks")}
          error={e("footerLinks")}
        />
      </Fieldset>
      <Fieldset legend={t("announcementLegend")}>
        <CheckboxField
          name="announcement.enabled"
          label={t("fields.announcement.enabled")}
          defaultChecked={checked("announcement.enabled")}
        />
        <TextField
          name="announcement.text"
          label={t("fields.announcement.text")}
          optional
          maxLength={240}
          defaultValue={v("announcement.text")}
          error={e("announcement.text")}
        />
        <TextField
          name="announcement.href"
          label={t("fields.announcement.href")}
          hint={t("hrefHint")}
          optional
          defaultValue={v("announcement.href")}
          error={e("announcement.href")}
        />
        <SelectField
          name="announcement.variant"
          label={t("fields.announcement.variant")}
          defaultValue={v("announcement.variant")}
          options={[
            { value: "info", label: t("variantInfo") },
            { value: "warning", label: t("variantWarning") },
          ]}
        />
      </Fieldset>
      <Fieldset legend={t("accessLegend")}>
        <CheckboxField
          name="registrationOpen"
          label={t("fields.registrationOpen")}
          defaultChecked={checked("registrationOpen")}
        />
        <CheckboxField
          name="maintenanceMode"
          label={t("fields.maintenanceMode")}
          defaultChecked={checked("maintenanceMode")}
        />
        <TextAreaField
          name="maintenanceMessage"
          label={t("fields.maintenanceMessage")}
          rows={2}
          maxLength={500}
          defaultValue={v("maintenanceMessage")}
          error={e("maintenanceMessage")}
        />
      </Fieldset>
      <SubmitButton pendingLabel={tc("saving")}>{t("save")}</SubmitButton>
    </form>
  );
}

const UPLOAD_FIELDS = [
  "imageMaxMb",
  "videoMaxMb",
  "documentMaxMb",
  "captionMaxKb",
  "userQuotaMb",
] as const;

export function UploadSettingsForm({ initial }: { initial: Values }) {
  const t = useTranslations("admin.settings");
  const tc = useTranslations("common");
  const { state, formAction, v, e } = useSettingsForm(saveUploadSettingsAction, initial);
  return (
    <form action={formAction} className="max-w-3xl space-y-6" noValidate>
      <FormStatus
        state={state}
        labels={Object.fromEntries(UPLOAD_FIELDS.map((k) => [k, t(`fields.${k}`)]))}
      />
      <Fieldset legend={t("uploadsLegend")}>
        <div className="grid gap-5 sm:grid-cols-2">
          {UPLOAD_FIELDS.map((name) => (
            <TextField
              key={name}
              name={name}
              label={t(`fields.${name}`)}
              inputMode="numeric"
              defaultValue={v(name)}
              error={e(name)}
            />
          ))}
        </div>
      </Fieldset>
      <SubmitButton pendingLabel={tc("saving")}>{t("save")}</SubmitButton>
    </form>
  );
}

export function HomepageForm({
  initial,
  articles,
  professionals,
}: {
  initial: Values & { featuredArticleIds?: never };
  articles: { id: string; title: string; featured: boolean }[];
  professionals: { id: string; name: string; featured: boolean }[];
}) {
  const t = useTranslations("admin.homepage");
  const tc = useTranslations("common");
  const { state, formAction, v, checked, e } = useSettingsForm(saveHomepageAction, initial);
  const field = (name: string, kind: "text" | "textarea" = "text", rows = 3) =>
    kind === "text" ? (
      <TextField
        name={name}
        label={t(`fields.${name}` as never)}
        optional={!name.startsWith("hero.title")}
        defaultValue={v(name)}
        error={e(name)}
      />
    ) : (
      <TextAreaField
        name={name}
        label={t(`fields.${name}` as never)}
        optional
        rows={rows}
        defaultValue={v(name)}
        error={e(name)}
      />
    );
  return (
    <form action={formAction} className="max-w-3xl space-y-8" noValidate>
      <FormStatus state={state} />
      <Fieldset legend={t("hero")}>
        {field("hero.title")}
        {field("hero.lead", "textarea")}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("hero.ctaLabel")}
          {field("hero.ctaHref")}
        </div>
      </Fieldset>
      <Fieldset legend={t("sections")}>
        <p className="text-sm text-muted-foreground">{t("sectionsHint")}</p>
        <ul className="divide-y divide-border">
          {HOME_SECTIONS.map((id) => (
            <li key={id} className="grid items-end gap-4 py-3 sm:grid-cols-[1fr_8rem]">
              <CheckboxField
                name={`section.${id}.visible`}
                label={t(`sectionNames.${id}`)}
                defaultChecked={checked(`section.${id}.visible`)}
              />
              <TextField
                name={`section.${id}.order`}
                label={t("order")}
                inputMode="numeric"
                defaultValue={v(`section.${id}.order`)}
              />
            </li>
          ))}
        </ul>
      </Fieldset>
      <Fieldset legend={t("sectionNames.whatIs")}>
        {field("whatIs.title")}
        {field("whatIs.body", "textarea", 6)}
      </Fieldset>
      <Fieldset legend={t("sectionNames.trust")}>
        {field("trust.title")}
        {field("trust.body", "textarea", 4)}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("trust.ctaLabel")}
          {field("trust.ctaHref")}
        </div>
      </Fieldset>
      <Fieldset legend={t("sectionNames.cta")}>
        {field("cta.title")}
        {field("cta.body", "textarea")}
        <div className="grid gap-5 sm:grid-cols-2">
          {field("cta.buttonLabel")}
          {field("cta.buttonHref")}
        </div>
      </Fieldset>
      <Fieldset legend={t("featuredArticles")}>
        <p className="text-sm text-muted-foreground">{t("featuredArticlesHint")}</p>
        {articles.length === 0 ? (
          <p>{t("noArticles")}</p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {articles.map((a) => (
              <li key={a.id} className="flex items-start gap-3">
                <input
                  id={`fa-${a.id}`}
                  type="checkbox"
                  name="featuredArticleIds"
                  value={a.id}
                  defaultChecked={a.featured}
                  className="mt-1 size-5 shrink-0 accent-primary"
                />
                <label htmlFor={`fa-${a.id}`}>{a.title}</label>
              </li>
            ))}
          </ul>
        )}
      </Fieldset>
      <Fieldset legend={t("featuredProfessionals")}>
        <p className="text-sm text-muted-foreground">{t("featuredProfessionalsHint")}</p>
        {professionals.length === 0 ? (
          <p>{t("noProfessionals")}</p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {professionals.map((p) => (
              <li key={p.id} className="flex items-start gap-3">
                <input
                  id={`fp-${p.id}`}
                  type="checkbox"
                  name="featuredProfessionalIds"
                  value={p.id}
                  defaultChecked={p.featured}
                  className="mt-1 size-5 shrink-0 accent-primary"
                />
                <label htmlFor={`fp-${p.id}`}>{p.name}</label>
              </li>
            ))}
          </ul>
        )}
      </Fieldset>
      <SubmitButton pendingLabel={tc("saving")}>{t("save")}</SubmitButton>
    </form>
  );
}
