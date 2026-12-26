# Veiledning for redaksjonen

For administratorer og redaktører på KjeveHelse. Alt du trenger, finner du under **Administrasjon** (`/admin`)
etter at du har logget inn.

## Roller

| Rolle         | Kan                                                                                           |
| ------------- | --------------------------------------------------------------------------------------------- |
| Administrator | Alt: også skrive og publisere egne artikler, endre profiler, slette kontoer og innstillinger. |
| Redaktør      | Gjennomgå og publisere artikler, redigere sider, FAQ, kategorier, forside, svare i innboksen. |
| Fagperson     | Skrive artikler og sende dem til gjennomgang, redigere egen profil og egne filer.             |

Redaktører og administratorer **må** bruke tofaktorinnlogging (en app som Microsoft Authenticator eller
Google Authenticator). Du blir bedt om å slå det på første gang du logger inn. Ta vare på reservekodene.

## Første innlogging

1. Logg inn med e-postadressen og det midlertidige passordet du fikk.
2. Slå på tofaktorinnlogging (du sendes dit automatisk).
3. Bytt passord under **Konto og sikkerhet**.

## Godkjenne fagpersoner

**Fagpersoner** viser nye registreringer. Kontroller navn, yrke og HPR-nummer i
[Helsepersonellregisteret](https://www.helsedirektoratet.no/tema/autorisasjon-og-spesialistutdanning/helsepersonellregisteret-hpr)
og se på dokumentasjonen som er lastet opp. Godkjenn eller avvis med en begrunnelse. Personen får e-post
i begge tilfeller.

Avviste registreringer slettes automatisk 6 måneder etter avslaget, med dokumentasjonen. Det samme gjelder
registreringer der e-postadressen ikke er bekreftet innen 6 måneder. Registreringer som venter på deg,
slettes ikke.

Endrer en godkjent fagperson navn, yrke, HPR-nummer eller tittel, må endringen godkjennes på nytt. Du ser
den på personens side.

## Artikler: fra innsendt til publisert

1. Fagpersonen sender inn. Artikkelen dukker opp under **Artikler → Til vurdering**, og du får varsel.
2. Åpne artikkelen og trykk **Start vurdering**. Sjekklisten viser om alt er på plass (ingress,
   kilder, alternativ tekst på bilder osv.). Er artikkelen allerede publisert, ser du nøyaktig hva som
   er endret.
3. Velg én av:
   - **Be om endringer**: skriv hva som må rettes. Forfatteren ser meldingen og kan sende inn på nytt.
   - **Godkjenn**: deretter **Publiser nå** eller **Planlegg publisering** (norsk tid).
   - **Avvis**: skriv en begrunnelse. Er en eldre versjon publisert, blir den liggende.
4. Publiserte artikler kan **avpubliseres**. De forsvinner da fra nettstedet og søket med en gang, og kan
   publiseres igjen senere.

Kommentarfeltet på artikkelen deles med forfatteren. Bruk det til spørsmål underveis.

**Faglige krav:** Ingen tall, studier eller sitater uten en kilde som faktisk finnes. Plassholdere som
`[KILDE MÅ LEGGES TIL]` må erstattes eller fjernes før publisering.

## Bilder og video i artikler

Sett markøren der bildet eller videoen skal stå, og bruk knappene over teksten:

- **Bilde**: JPG, PNG, WebP eller AVIF. Skriv en alternativ tekst som beskriver bildet for dem som ikke ser det.
- **Bildegalleri**: to eller flere bilder sammen, f.eks. trinnene i en øvelse.
- **Video**: MP4, MOV eller WebM. Gi videoen en tittel, og last helst opp teksting (.vtt).
- **YouTube/Vimeo**: lim inn lenken. Videoen lastes først når leseren trykker på den.

Store videoer tar noen minutter å behandle. Største filstørrelse settes under **Innstillinger**. Kan noen
kjennes igjen, må du ha skriftlig samtykke. Bruk bare bilder og videoer du har rett til å publisere.

## Egne artikler og full kontroll (administrator)

Administratoren har det faglige ansvaret for nettstedet og må selv være kvalifisert helsepersonell.

- **Skrive selv:** **Artikler → Ny artikkel**. Når sjekklisten er i orden, trykker du **Publiser nå**.
  Du står da som den som har gjennomgått artikkelen faglig.
- **Egen profil:** fyll ut **Profil** i dashbordet, ellers vises artiklene dine uten yrke. Endringene dine
  vises med en gang.
- **Andres artikler:** åpne artikkelen og velg **Rediger artikkelen** eller **Slett artikkelen**. Er den til
  vurdering, velger du **Lag ny versjon** først. Sletting kan ikke angres; avpublisering kan.
- **Andres profiler:** **Fagpersoner → personen → Rediger profilen**.
- **Slette en konto:** **Brukere → personen → Slett kontoen**. Du må skrive ditt eget passord. Profilen,
  artiklene og filene til personen slettes for godt.

Alt dette havner i aktivitetsloggen, og personen det gjelder, får beskjed.

## Sider

**Sider** har to typer:

- **Kunnskapssider**: temaene under «Kunnskap», f.eks. symptomer og behandling.
- **Faste sider**: «Om oss», «Personvern», «Tilgjengelighet» osv.

**Lagre utkast** lagrer en ny versjon uten at nettstedet endres. **Lagre og publiser** gjør versjonen
synlig. Når en kunnskapsside er faglig gjennomgått, krysser du av for det ved publisering. Da står
«Sist faglig gjennomgått» med ditt navn og dato på siden.

Alle versjoner ligger i versjonsloggen og kan gjenopprettes. Endrer du adressen til en publisert side,
lages det automatisk en viderekobling fra den gamle adressen.

> Sidene fra oppstarten er **utkast som må gjennomgås faglig** før de publiseres.

## Spørsmål og svar, kategorier og emner

- **Spørsmål og svar**: lag først en kategori, deretter spørsmål. Et spørsmål vises først når det er
  merket som publisert.
- **Kategorier og emner**: hver artikkel har én kategori og kan ha flere emner. Endringer gjelder med
  en gang. En kategori som er i bruk, kan ikke slettes.

## Forsiden

**Forside** styrer toppteksten, rekkefølgen på seksjonene, hvilke seksjoner som vises, og hvilke artikler
og fagpersoner som fremheves (opptil 6 av hver).

## Innboks og spamfilter

- **Meldinger** samler henvendelser fra kontaktskjemaet. Svar med «Svar på e-post» og merk meldingen
  som besvart. Meldinger slettes automatisk etter 12 måneder.
- Meldinger kan inneholde helseopplysninger selv om skjemaet ber om det motsatte. **Ikke videresend
  eller kopier dem til andre systemer.** Gi gjerne et generelt svar og be personen kontakte fastlege
  eller tannlege.
- **Spamfilter**: meldinger med ord fra listen, eller med mer enn tre lenker, havner i spam-mappen.

## Viderekoblinger

Brukes når en adresse er flyttet, f.eks. `/gammel-side` → `/kunnskap/ny-side`. Endringer virker innen ett
minutt. Antall treff vises i listen.

## Brukere og roller (administrator)

**Brukere** viser alle kontoer. Her kan du endre rolle (fagperson, redaktør, administrator), suspendere og
gjenåpne kontoer. Rolleendring logger brukeren ut. Du kan ikke endre din egen rolle, og den siste
administratoren kan ikke miste rollen.

## Innstillinger (administrator)

- **Kunngjøring**: en stripe øverst på alle sider, f.eks. ved driftsmeldinger.
- **Åpen registrering**: slå av for å stoppe nye registreringer av fagpersoner.
- **Vedlikeholdsmodus**: stenger nettstedet for alle unntatt redaksjonen. Innloggingssiden virker
  fortsatt.
- **Opplastinger**: maksstørrelser og lagringskvote per fagperson.

## Aktivitetslogg og eksport (administrator)

**Aktivitetslogg** viser alle endringer: hvem, hva og når. Den kan ikke endres og oppbevares i 5 år.
Filtrer på handling (f.eks. `article.` eller `user.roleChanged`), person, mål eller dato. Listene over
artikler, brukere og aktivitet kan lastes ned som CSV. Selve nedlastingen blir også logget. CSV-filer
med brukere inneholder personopplysninger: lagre dem trygt og slett dem når du er ferdig.

## Personvern: innsyn og sletting

- Fagpersoner kan selv laste ned alle data om seg og slette kontoen under **Konto og sikkerhet → Dine data**.
- Ber noen om innsyn eller sletting på e-post, svar innen 30 dager. Henvis til selvbetjeningen hvis de
  har konto. Ellers sletter du meldingene deres i innboksen.
- Ber noen med konto deg om å slette den, kan en administrator gjøre det under **Brukere**.
- Redaktører og administratorer kan ikke slette sin egen konto. En annen administrator må gjøre det.

## Hvis noe går galt

- **En artikkel med feil er publisert:** avpubliser den med en gang, og rett den deretter.
- **Mistanke om innbrudd på en konto:** suspender kontoen under **Brukere** (alle innlogginger avsluttes),
  og se i aktivitetsloggen hva kontoen har gjort.
- **Opplastinger blir stående som «behandles»** eller planlagte artikler publiseres ikke: gi beskjed til
  teknisk ansvarlig. Jobbtjenesten (worker) kjører trolig ikke.
