import type { Lang } from './i18n'
import {
  STAGES as LEGACY_STAGES,
  type Analysis,
  type MetricId,
} from './analysisReview'

export type LocalizedText = Record<Lang, string>

export interface ReviewChoice {
  value: string
  label: LocalizedText
}

export interface ReviewField {
  id: string
  label: LocalizedText
  placeholder?: LocalizedText
  kind?: 'text' | 'choice'
  options?: ReviewChoice[]
  optional?: boolean
}

export interface ReviewWorkspaceStep {
  id: string
  groupId: string
  groupLabel: LocalizedText
  title: LocalizedText
  question: LocalizedText
  purpose?: LocalizedText
  fields: ReviewField[]
  metrics?: MetricId[]
  optional?: boolean
  legacyStageIndex?: number
}

const ANSWER_LABEL: LocalizedText = {
  en: 'Your conclusion',
  ru: 'Твой вывод',
  uk: 'Твій висновок',
}

const DEFAULT_PLACEHOLDER: LocalizedText = {
  en: 'Write a short, specific answer based on your trades…',
  ru: 'Коротко и конкретно, опираясь на свои сделки…',
  uk: 'Коротко й конкретно, спираючись на свої угоди…',
}

export const TRADE_REVIEW_STEPS: ReviewWorkspaceStep[] = [
  {
    id: 'result',
    groupId: 'understand',
    groupLabel: { en: 'Understand', ru: 'Понять', uk: 'Зрозуміти' },
    title: { en: 'Result', ru: 'Результат', uk: 'Результат' },
    question: {
      en: 'What was genuinely different from your usual trading in this period?',
      ru: 'Что в этом периоде действительно отличалось от твоей обычной торговли?',
      uk: 'Що в цьому періоді справді відрізнялося від твоєї звичайної торгівлі?',
    },
    purpose: {
      en: 'Describe the change behind the numbers. Do not simply repeat the P&L.',
      ru: 'Опиши изменение, которое стоит за цифрами. Не повторяй просто P&L.',
      uk: 'Опиши зміну, що стоїть за цифрами. Не повторюй просто P&L.',
    },
    metrics: ['net', 'expectancy', 'winRate', 'tradeCount'],
    fields: [
      {
        id: 'v2.result.summary',
        label: ANSWER_LABEL,
        placeholder: {
          en: 'For example: the result improved, but mostly because winners were held longer—not because there were more winning trades.',
          ru: 'Например: результат вырос в основном потому, что я дольше держал прибыльные сделки, а не потому, что чаще выигрывал.',
          uk: 'Наприклад: результат зріс переважно тому, що я довше тримав прибуткові угоди, а не тому, що частіше вигравав.',
        },
      },
    ],
  },
  {
    id: 'source',
    groupId: 'understand',
    groupLabel: { en: 'Understand', ru: 'Понять', uk: 'Зрозуміти' },
    title: { en: 'Source', ru: 'Источник', uk: 'Джерело' },
    question: {
      en: 'Where was the result created—and where was it lost?',
      ru: 'Где был создан результат — и где он был потерян?',
      uk: 'Де був створений результат — і де його було втрачено?',
    },
    purpose: {
      en: 'Name the setups, instruments, sessions or decisions that mattered most.',
      ru: 'Назови сетапы, инструменты, сессии или решения, которые повлияли сильнее всего.',
      uk: 'Назви сетапи, інструменти, сесії або рішення, що вплинули найбільше.',
    },
    metrics: ['avgWin', 'avgLoss', 'profitFactor'],
    fields: [
      {
        id: 'v2.source.summary',
        label: ANSWER_LABEL,
        placeholder: {
          en: 'Profit came from… Losses were concentrated in…',
          ru: 'Основная прибыль пришла из… Убытки концентрировались в…',
          uk: 'Основний прибуток прийшов із… Збитки концентрувалися в…',
        },
      },
    ],
  },
  {
    id: 'execution',
    groupId: 'diagnose',
    groupLabel: { en: 'Diagnose', ru: 'Диагностировать', uk: 'Діагностувати' },
    title: { en: 'Execution', ru: 'Исполнение', uk: 'Виконання' },
    question: {
      en: 'What influenced the result more: the strategy or the quality of execution?',
      ru: 'Что сильнее повлияло на результат: стратегия или качество исполнения?',
      uk: 'Що сильніше вплинуло на результат: стратегія чи якість виконання?',
    },
    purpose: {
      en: 'A good trade can lose and a bad trade can win. Separate the quality of the decision from its outcome.',
      ru: 'Хорошая сделка может закрыться в минус, а плохая — в плюс. Отдели качество решения от его исхода.',
      uk: 'Хороша угода може закритися в мінус, а погана — у плюс. Відокрем якість рішення від його результату.',
    },
    metrics: ['planFollowed', 'mistakes'],
    fields: [
      {
        id: 'v2.execution.type',
        label: { en: 'Primary source', ru: 'Главный источник', uk: 'Головне джерело' },
        kind: 'choice',
        options: [
          { value: 'strategy', label: { en: 'Strategy', ru: 'Стратегия', uk: 'Стратегія' } },
          { value: 'execution', label: { en: 'Execution', ru: 'Исполнение', uk: 'Виконання' } },
          { value: 'both', label: { en: 'Both', ru: 'Оба фактора', uk: 'Обидва фактори' } },
          { value: 'insufficient', label: { en: 'Not enough data', ru: 'Недостаточно данных', uk: 'Недостатньо даних' } },
        ],
      },
      {
        id: 'v2.execution.evidence',
        label: { en: 'What proves it?', ru: 'Что это подтверждает?', uk: 'Що це підтверджує?' },
        placeholder: {
          en: 'Use two or three concrete trades, rule breaks or plan-followed losses as evidence…',
          ru: 'Приведи две-три конкретные сделки, нарушения правил или плановые убытки…',
          uk: 'Наведи дві-три конкретні угоди, порушення правил або планові збитки…',
        },
      },
    ],
  },
  {
    id: 'pattern',
    groupId: 'diagnose',
    groupLabel: { en: 'Diagnose', ru: 'Диагностировать', uk: 'Діагностувати' },
    title: { en: 'Pattern', ru: 'Паттерн', uk: 'Патерн' },
    question: {
      en: 'Which repeated pattern had the strongest effect on your decisions?',
      ru: 'Какой повторяющийся паттерн сильнее всего влиял на твои решения?',
      uk: 'Який повторюваний патерн найбільше впливав на твої рішення?',
    },
    purpose: {
      en: 'Look for a repeatable trigger and behavior, not a one-off mistake.',
      ru: 'Ищи повторяемую связку «триггер → действие», а не единичную ошибку.',
      uk: 'Шукай повторюваний зв’язок «тригер → дія», а не одиничну помилку.',
    },
    metrics: ['mistakes', 'maxDD'],
    fields: [
      {
        id: 'v2.pattern.summary',
        label: { en: 'Repeated behavior', ru: 'Повторяемое поведение', uk: 'Повторювана поведінка' },
        placeholder: {
          en: 'For example: after a losing trade I entered the next setup too early…',
          ru: 'Например: после убыточной сделки я слишком рано входил в следующий сетап…',
          uk: 'Наприклад: після збиткової угоди я надто рано входив у наступний сетап…',
        },
      },
      {
        id: 'v2.pattern.trigger',
        label: { en: 'What triggers it?', ru: 'Что его запускает?', uk: 'Що його запускає?' },
        placeholder: {
          en: 'Loss, missed move, boredom, overconfidence, time pressure…',
          ru: 'Убыток, пропущенное движение, скука, самоуверенность, спешка…',
          uk: 'Збиток, пропущений рух, нудьга, самовпевненість, поспіх…',
        },
      },
    ],
  },
  {
    id: 'decision',
    groupId: 'decide',
    groupLabel: { en: 'Decide', ru: 'Решить', uk: 'Вирішити' },
    title: { en: 'Decision', ru: 'Решение', uk: 'Рішення' },
    question: {
      en: 'What will you preserve—and what will you stop next period?',
      ru: 'Что ты сохранишь — и что прекратишь в следующем периоде?',
      uk: 'Що ти збережеш — і що припиниш у наступному періоді?',
    },
    purpose: {
      en: 'Protect what already works before adding anything new.',
      ru: 'Сначала защити то, что уже работает, и убери главную утечку.',
      uk: 'Спочатку захисти те, що вже працює, і прибери головний витік.',
    },
    fields: [
      {
        id: 'v2.decision.keep',
        label: { en: 'Preserve', ru: 'Сохранить', uk: 'Зберегти' },
        placeholder: { en: 'The behavior, setup or rule worth repeating…', ru: 'Поведение, сетап или правило, которое стоит повторять…', uk: 'Поведінка, сетап або правило, яке варто повторювати…' },
      },
      {
        id: 'v2.decision.stop',
        label: { en: 'Stop', ru: 'Прекратить', uk: 'Припинити' },
        placeholder: { en: 'The single leak you will remove or limit…', ru: 'Одна утечка, которую ты уберёшь или ограничишь…', uk: 'Один витік, який ти прибереш або обмежиш…' },
      },
    ],
  },
  {
    id: 'rule',
    groupId: 'decide',
    groupLabel: { en: 'Decide', ru: 'Решить', uk: 'Вирішити' },
    title: { en: 'Rule', ru: 'Правило', uk: 'Правило' },
    question: {
      en: 'What one rule will you take into the next period?',
      ru: 'Какое одно правило ты берёшь в следующий период?',
      uk: 'Яке одне правило ти береш у наступний період?',
    },
    purpose: {
      en: 'One measurable change is stronger than ten vague intentions.',
      ru: 'Одно измеримое изменение сильнее десяти размытых намерений.',
      uk: 'Одна вимірювана зміна сильніша за десять розмитих намірів.',
    },
    fields: [
      {
        id: 'v2.rule.text',
        label: { en: 'Rule for the next period', ru: 'Правило на следующий период', uk: 'Правило на наступний період' },
        placeholder: {
          en: 'Trigger → action → limit. Example: after two losses → stop until the next session → no exceptions.',
          ru: 'Триггер → действие → ограничение. Например: после двух убытков → закончить до следующей сессии → без исключений.',
          uk: 'Тригер → дія → обмеження. Наприклад: після двох збитків → завершити до наступної сесії → без винятків.',
        },
      },
      {
        id: 'v2.rule.measure',
        label: { en: 'How will you verify it?', ru: 'Как проверить, что правило работает?', uk: 'Як перевірити, що правило працює?' },
        placeholder: {
          en: 'A measurable target, for example: rule followed in at least 90% of relevant situations.',
          ru: 'Измеримая цель, например: правило соблюдено минимум в 90% подходящих ситуаций.',
          uk: 'Вимірювана ціль, наприклад: правило дотримано щонайменше у 90% відповідних ситуацій.',
        },
      },
    ],
  },
]

export const DETAILED_REVIEW_STEPS: ReviewWorkspaceStep[] = LEGACY_STAGES.flatMap((stage, stageIndex) =>
  stage.questions.map((question) => ({
    id: `legacy.${question.id}`,
    groupId: stage.id,
    groupLabel: stage.title,
    title: stage.title,
    question: question.label,
    purpose: question.help,
    metrics: question.metrics,
    optional: stage.optional,
    legacyStageIndex: stageIndex,
    fields: [
      {
        id: question.id,
        label: ANSWER_LABEL,
        placeholder: DEFAULT_PLACEHOLDER,
        optional: stage.optional,
      },
    ],
  })),
)

export function localized(text: LocalizedText, lang: Lang): string {
  return text[lang]
}

export function migrateCompactDraft(
  analysis: Analysis,
  lang: Lang,
): Partial<Analysis> | null {
  if (analysis.version !== 2 || analysis.status !== 'draft') return null

  const answers = { ...(analysis.answers ?? {}) }
  const copyAnswer = (sourceId: string, targetId: string) => {
    const source = (answers[sourceId] ?? '').trim()
    if (source && !(answers[targetId] ?? '').trim()) answers[targetId] = source
  }

  copyAnswer('v2.result.summary', 'perf.net')
  copyAnswer('v2.source.summary', 'pos.common')
  copyAnswer('v2.decision.keep', 'imp.boost')
  copyAnswer('v2.decision.stop', 'imp.remove')
  copyAnswer('v2.rule.text', 'imp.solution')
  copyAnswer('v2.rule.measure', 'imp.kpi')

  if (!(answers['plan.errors'] ?? '').trim()) {
    const executionType = (answers['v2.execution.type'] ?? '').trim()
    const executionEvidence = (answers['v2.execution.evidence'] ?? '').trim()
    const executionStep = TRADE_REVIEW_STEPS.find((step) => step.id === 'execution')
    const executionField = executionStep?.fields.find((field) => field.id === 'v2.execution.type')
    const executionLabel = executionField?.options?.find((option) => option.value === executionType)?.label[lang]
    const combined = [executionLabel, executionEvidence].filter(Boolean).join('\n\n')
    if (combined) answers['plan.errors'] = combined
  }

  if (!(answers['psy.patterns'] ?? '').trim()) {
    const pattern = (answers['v2.pattern.summary'] ?? '').trim()
    const trigger = (answers['v2.pattern.trigger'] ?? '').trim()
    const triggerLabel = lang === 'ru' ? 'Триггер' : lang === 'uk' ? 'Тригер' : 'Trigger'
    const combined = [pattern, trigger ? `${triggerLabel}: ${trigger}` : ''].filter(Boolean).join('\n\n')
    if (combined) answers['psy.patterns'] = combined
  }

  return {
    version: 3,
    answers,
    cursor: 0,
    stage: 0,
  }
}

export function workspaceStepsFor(
  analysis: Pick<Analysis, 'version' | 'status'> & Partial<Pick<Analysis, 'answers'>>,
): ReviewWorkspaceStep[] {
  return analysis.version === 2 && analysis.status === 'done' ? TRADE_REVIEW_STEPS : DETAILED_REVIEW_STEPS
}

export function workspaceStepComplete(
  step: ReviewWorkspaceStep,
  answers: Record<string, string>,
): boolean {
  if (step.optional) return true
  return step.fields.every((field) => field.optional || (answers[field.id] ?? '').trim().length > 0)
}

export function workspaceProgress(
  analysis: Pick<Analysis, 'version' | 'status' | 'answers'>,
): number {
  const steps = workspaceStepsFor(analysis)
  const required = steps.filter((step) => !step.optional)
  if (required.length === 0) return 0
  return required.filter((step) => workspaceStepComplete(step, analysis.answers ?? {})).length / required.length
}

export function firstIncompleteWorkspaceStep(
  steps: ReviewWorkspaceStep[],
  answers: Record<string, string>,
): number {
  const index = steps.findIndex((step) => !workspaceStepComplete(step, answers))
  return index === -1 ? Math.max(steps.length - 1, 0) : index
}

export function answerDisplay(
  field: ReviewField,
  value: string,
  lang: Lang,
): string {
  if (field.kind !== 'choice') return value
  return field.options?.find((option) => option.value === value)?.label[lang] ?? value
}
