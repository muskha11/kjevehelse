"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import { MediaPicker } from "@/components/editor/media-picker";
import { FormStatus } from "@/components/forms/error-summary";
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { initialFormState } from "@/lib/form-state";
import { PROFESSIONS } from "@/lib/professions";
import { updateProfileAction } from "@/server/actions/profile";

export type ProfileFormValues = Record<
  | "name"
  | "profession"
  | "professionOther"
  | "hprNumber"
  | "authorization"
  | "title"
  | "workplace"
  | "city"
  | "county"
  | "bio"
  | "education"
  | "specialties"
  | "yearsExperience"
  | "clinicName"
  | "clinicAddress"
  | "website"
  | "bookingUrl"
  | "languages"
  | "photoId",
  string
> & { visible: boolean };

export function ProfileForm({
  initial,
  photoUrl,
}: {
  initial: ProfileFormValues;
  photoUrl: string | null;
}) {
  const t = useTranslations("profileEditor");
  const ta = useTranslations("auth");
  const tp = useTranslations("professions");
  const [state, action] = useActionState(updateProfileAction, initialFormState);
  const v = state.status === "error" ? { ...initial, ...state.values } : initial;
  const e = state.fieldErrors ?? {};
  const [photo, setPhoto] = useState<{ id: string; url: string | null }>({
    id: initial.photoId,
    url: photoUrl,
  });
  const [picking, setPicking] = useState(false);

  const labels = {
    name: ta("name"),
    profession: ta("profession"),
    professionOther: ta("professionOther"),
    hprNumber: ta("hprNumber"),
    authorization: ta("authorization"),
    title: t("title_"),
    workplace: ta("workplace"),
    city: ta("city"),
    county: t("county"),
    bio: t("bio"),
    education: t("education"),
    specialties: t("specialties"),
    yearsExperience: t("yearsExperience"),
    clinicName: t("clinicName"),
    clinicAddress: t("clinicAddress"),
    website: t("website"),
    bookingUrl: t("bookingUrl"),
    languages: t("languages"),
  };
  const section = "space-y-5 rounded-xl border border-border p-5";

  return (
    <form action={action} className="max-w-3xl space-y-8" noValidate>
      <FormStatus state={state} labels={labels} />

      <fieldset className={section}>
        <legend className="px-1 text-lg font-bold">{t("sectionCredentials")}</legend>
        <p className="text-sm text-muted-foreground">{t("credentialsHint")}</p>
        <TextField
          name="name"
          label={labels.name}
          autoComplete="name"
          defaultValue={v.name}
          error={e.name}
        />
        <SelectField
          name="profession"
          label={labels.profession}
          defaultValue={v.profession}
          error={e.profession}
          options={PROFESSIONS.map((p) => ({ value: p, label: tp(p) }))}
        />
        <TextField
          name="professionOther"
          label={labels.professionOther}
          optional
          defaultValue={v.professionOther}
          error={e.professionOther}
        />
        <TextField
          name="title"
          label={labels.title}
          optional
          hint={t("titleHint")}
          defaultValue={v.title}
          error={e.title}
        />
        <TextField
          name="hprNumber"
          label={labels.hprNumber}
          inputMode="numeric"
          hint={ta("hprHint")}
          defaultValue={v.hprNumber}
          error={e.hprNumber}
        />
        <TextAreaField
          name="authorization"
          label={labels.authorization}
          optional
          hint={ta("authorizationHint")}
          defaultValue={v.authorization}
          error={e.authorization}
        />
      </fieldset>

      <fieldset className={section}>
        <legend className="px-1 text-lg font-bold">{t("sectionPhoto")}</legend>
        <p className="text-sm text-muted-foreground">{t("photoHint")}</p>
        <input type="hidden" name="photoId" value={photo.id} />
        <div className="flex flex-wrap items-center gap-4">
          {photo.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview of the chosen public derivative
            <img src={photo.url} alt="" className="size-24 rounded-full object-cover" />
          ) : (
            <p className="text-sm">{t("noPhoto")}</p>
          )}
          <Button type="button" variant="outline" onClick={() => setPicking(true)}>
            {t("choosePhoto")}
          </Button>
          {photo.id && (
            <Button type="button" variant="ghost" onClick={() => setPhoto({ id: "", url: null })}>
              {t("removePhoto")}
            </Button>
          )}
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className="px-1 text-lg font-bold">{t("sectionPractice")}</legend>
        <TextField
          name="workplace"
          label={labels.workplace}
          defaultValue={v.workplace}
          error={e.workplace}
        />
        <TextField
          name="clinicName"
          label={labels.clinicName}
          optional
          defaultValue={v.clinicName}
          error={e.clinicName}
        />
        <TextField
          name="clinicAddress"
          label={labels.clinicAddress}
          optional
          autoComplete="street-address"
          defaultValue={v.clinicAddress}
          error={e.clinicAddress}
        />
        <TextField name="city" label={labels.city} defaultValue={v.city} error={e.city} />
        <TextField
          name="county"
          label={labels.county}
          optional
          defaultValue={v.county}
          error={e.county}
        />
      </fieldset>

      <fieldset className={section}>
        <legend className="px-1 text-lg font-bold">{t("sectionAbout")}</legend>
        <TextAreaField
          name="bio"
          label={labels.bio}
          optional
          hint={t("bioHint")}
          defaultValue={v.bio}
          error={e.bio}
          rows={8}
        />
        <TextAreaField
          name="education"
          label={labels.education}
          optional
          defaultValue={v.education}
          error={e.education}
        />
        <TextField
          name="specialties"
          label={labels.specialties}
          optional
          hint={t("specialtiesHint")}
          defaultValue={v.specialties}
          error={e.specialties}
        />
        <TextField
          name="yearsExperience"
          label={labels.yearsExperience}
          optional
          inputMode="numeric"
          defaultValue={v.yearsExperience}
          error={e.yearsExperience}
        />
        <TextField
          name="languages"
          label={labels.languages}
          optional
          hint={t("languagesHint")}
          defaultValue={v.languages}
          error={e.languages}
        />
      </fieldset>

      <fieldset className={section}>
        <legend className="px-1 text-lg font-bold">{t("sectionLinks")}</legend>
        <TextField
          name="website"
          label={labels.website}
          type="url"
          optional
          defaultValue={v.website}
          error={e.website}
        />
        <TextField
          name="bookingUrl"
          label={labels.bookingUrl}
          type="url"
          optional
          defaultValue={v.bookingUrl}
          error={e.bookingUrl}
        />
        <CheckboxField
          name="visible"
          label={t("visible")}
          defaultChecked={v.visible === true || String(v.visible) === "on"}
        />
      </fieldset>

      <SubmitButton pendingLabel={t("saving")}>{t("save")}</SubmitButton>

      {picking && (
        <Dialog open onOpenChange={(o) => !o && setPicking(false)} title={t("choosePhoto")}>
          <MediaPicker
            kind="IMAGE"
            selected={photo.id ? [photo.id] : []}
            onToggle={(m) => {
              setPhoto({ id: m.id, url: m.preview?.kind === "IMAGE" ? m.preview.src : null });
              setPicking(false);
            }}
          />
        </Dialog>
      )}
    </form>
  );
}
