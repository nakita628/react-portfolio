import { Button, Chip } from '@heroui/react'
import { Link } from '@tanstack/react-router'
import { CODE } from 'er-studio-react'
import { LuArrowRight, LuCircleCheck, LuDatabase, LuLanguages, LuSprout } from 'react-icons/lu'

import { CarryOver } from '@/components/carry-over'
import { Readings } from '@/components/readings'
import { AlertBanner } from '@/components/ui/alert-banner'
import { Notice } from '@/components/ui/notice'
import { Page } from '@/components/ui/page'
import { PageHeader } from '@/components/ui/page-header'
import { Prose } from '@/components/ui/prose'
import { ResetDialog } from '@/components/ui/reset-dialog'
import { Section } from '@/components/ui/section'
import { SqlFile } from '@/components/ui/sql-file'
import { useCarry } from '@/hooks/use-carry'
import { useMigrate } from '@/hooks/use-migrate'

const STANDING = {
  'in-step': 'success',
  behind: 'accent',
  stale: 'warning',
  drifted: 'warning',
} as const

/**
 * The Migrate page: how the database came to be and what would change it next, as SQL read out a
 * statement at a time, for someone who does not read SQL yet. It runs the next migration, and
 * makes the database again from its migrations and its seed.
 */
export function MigrateView() {
  const migrate = useMigrate()
  const carry = useCarry()
  const { t, standing, next, history, seed, seedUnfit, drift, refusal, blocked } = migrate
  const { trial } = carry
  return (
    <Page>
      <PageHeader title={t.title}>
        {standing === null ? null : (
          <Chip color={STANDING[standing]} variant="soft" size="sm">
            {t.states[standing]}
          </Chip>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <Button variant="ghost" onPress={migrate.switchLanguage}>
            <LuLanguages size={15} />
            {/* On a phone the two buttons share a line: this one keeps its name for a screen reader. */}
            <span className="max-sm:sr-only">{t.switchLanguage}</span>
          </Button>
          <ResetDialog
            label={t.reset}
            title={t.resetTitle}
            cancel={t.cancel}
            confirm={t.confirmReset}
            onConfirm={() => void migrate.reset()}
          >
            <p className="m-0">
              <Prose>{t.resetNote}</Prose>
            </p>
            <ol className="my-2 flex list-decimal flex-col gap-1 pl-5">
              {t.resetSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="m-0 font-semibold">{t.resetLoss}</p>
            {seedUnfit === 0 ? null : (
              <p className="m-0 mt-2 text-(--erk-danger)">{t.resetUnfit(seedUnfit)}</p>
            )}
          </ResetDialog>
        </span>
      </PageHeader>
      {blocked === null ? null : <AlertBanner>{blocked}</AlertBanner>}
      <div className="min-h-0 flex-1 overflow-y-auto bg-(--erk-canvas)" lang={migrate.language}>
        <div className="flex max-w-[56rem] flex-col gap-8 px-6 pt-5 pb-10">
          <p className="m-0 text-[14px] leading-relaxed text-(--erk-ink)">
            <Prose>{t.intro}</Prose>
          </p>

          {drift === null ? null : (
            <Notice tone="warn" title={t.driftTitle}>
              <p className="m-0">
                <Prose>{t.driftDescription}</Prose>
              </p>
              <pre
                className={`m-0 overflow-auto rounded-md border border-(--erk-line) bg-(--erk-surface) px-3 py-2 ${CODE}`}
              >
                {drift}
              </pre>
              <p className="m-0">{t.driftRemedy}</p>
            </Notice>
          )}

          <Section
            title={t.nextTitle}
            description={<Prose>{standing === 'stale' ? t.nextStale : t.nextDescription}</Prose>}
          >
            {next === null && carry.tables.length === 0 ? (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-(--erk-line-strong) px-4 py-4">
                <p className="m-0 text-[13.5px] leading-relaxed text-(--erk-muted)">{t.upToDate}</p>
                <Link
                  to="/prisma"
                  className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-(--erk-accent-text) hover:underline"
                >
                  {t.openSchema}
                  <LuArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <>
                {carry.tables.length === 0 ? null : (
                  <CarryOver t={t.carry} tables={carry.tables} onAnswer={carry.answer} />
                )}
                {/* Rows that are behind the schema make a migration only once it is said how. */}
                {next === null ? null : (
                  <SqlFile
                    path={`migrations/…_${next.name}/migration.sql`}
                    meta={
                      <Chip color="accent" variant="soft" size="sm">
                        {t.notApplied}
                      </Chip>
                    }
                    open
                  >
                    <Readings statements={next.statements} t={t} />
                    <div className="flex flex-col gap-3 border-t border-(--erk-line) bg-(--erk-surface2) px-4 py-3.5">
                      {/* What SQLite said to a migration it was given says more than a trial of it. */}
                      {trial === null || refusal !== null ? null : trial.refused === null ? (
                        <p className="m-0 flex items-start gap-1.5 text-[13px] leading-relaxed text-(--erk-kind-source)">
                          <LuCircleCheck size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                          {trial.text}
                        </p>
                      ) : (
                        <Notice tone="danger" title={trial.text}>
                          <p className={`m-0 break-words ${CODE}`}>{trial.refused}</p>
                          {trial.hint === null ? null : (
                            <p className="m-0">
                              <Prose>{trial.hint}</Prose>
                            </p>
                          )}
                        </Notice>
                      )}
                      {trial === null || trial.cautions.length === 0 ? null : (
                        <Notice tone="warn">
                          {trial.cautions.map((caution) => (
                            <p key={caution} className="m-0">
                              <Prose>{caution}</Prose>
                            </p>
                          ))}
                        </Notice>
                      )}
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <Button
                          className="shrink-0"
                          variant="primary"
                          isDisabled={drift !== null}
                          onPress={() => void migrate.migrate()}
                        >
                          <LuDatabase size={15} />
                          {t.migrate}
                        </Button>
                        <p className="m-0 text-[13px] leading-relaxed text-(--erk-muted)">
                          <Prose>{drift === null ? t.migrateNote : t.driftBlocks}</Prose>
                        </p>
                      </div>
                    </div>
                  </SqlFile>
                )}
              </>
            )}
            {refusal === null ? null : (
              <Notice tone="danger" title={t.refusedTitle}>
                <p className={`m-0 break-words ${CODE}`}>{refusal.reason}</p>
                <p className="m-0">{t.refusedNote}</p>
                {refusal.hint === null ? null : (
                  <p className="m-0">
                    <Prose>{refusal.hint}</Prose>
                  </p>
                )}
              </Notice>
            )}
          </Section>

          <Section title={t.historyTitle} description={t.historyDescription}>
            {history.map(({ name, applied, statements }, index) => (
              <SqlFile
                key={name}
                path={`migrations/${name}/migration.sql`}
                meta={`${t.statements(statements.length)} · ${applied}`}
                open={index === history.length - 1}
              >
                <Readings statements={statements} t={t} />
              </SqlFile>
            ))}
          </Section>

          <Section title={t.seedTitle} description={<Prose>{t.seedDescription}</Prose>}>
            {migrate.seedRefused || seedUnfit > 0 ? (
              <Notice tone="warn">
                <p className="m-0">
                  {migrate.seedRefused ? t.seedStale : t.seedOutdated(seedUnfit)}
                </p>
              </Notice>
            ) : null}
            <SqlFile path="seed.sql" meta={t.statements(seed.length)} open>
              {seed.length === 0 ? (
                <p className="m-0 px-4 py-4 text-[13.5px] leading-relaxed text-(--erk-muted)">
                  {t.seedEmpty}
                </p>
              ) : (
                <Readings statements={seed} t={t} />
              )}
              <div className="flex flex-col gap-3 border-t border-(--erk-line) bg-(--erk-surface2) px-4 py-3.5 sm:flex-row sm:items-center">
                <Button
                  className="shrink-0"
                  variant="secondary"
                  isDisabled={drift !== null}
                  onPress={() => void migrate.keepSeed()}
                >
                  <LuSprout size={15} />
                  {t.seedKeep}
                </Button>
                <p className="m-0 text-[13px] leading-relaxed text-(--erk-muted)">
                  {drift === null ? t.seedKeepNote : t.seedKeepBlocked}
                </p>
              </div>
            </SqlFile>
          </Section>
        </div>
      </div>
    </Page>
  )
}
