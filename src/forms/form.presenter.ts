import { Form, FormQuestionGroup } from '../domain/entities/form';
import { toBrazilTimestamp } from '../base/date-timezone.helper';
import { toQuestionResponse } from '../questions/question.presenter';

function toFormQuestionResponse(group: string | FormQuestionGroup) {
  if (typeof group === 'string') return group;

  return toQuestionResponse({
    id: group.id,
    question: group.question || '',
    answerType: group.answerType || 'String',
    isRequired: group.isRequired ?? false,
    isMultiple: group.isMultiple ?? false,
    presetValues: group.presetValues || [],
    role: group.role,
  });
}

export function toFormResponse(form: Form) {
  return {
    _id: form.id,
    NAME: (form as any).name,
    VERSION: (form as any).version,
    CREATEDBY: (form as any).createdBy,
    PAGES: (form.pages || []).map((page: any) => ({
      NAME: page.name,
      ROLE: page.role,
      QUIZES: (page.quizes || []).map((quiz: any) => ({
        CATEGORY: quiz.category,
        QUESTIONS: (quiz.questions || []).map((question: any) => ({
          GROUP: (question.group || []).map(toFormQuestionResponse),
          IS_MULTIPLE: question.isMultiple,
        })),
      })),
    })),
    createdAt: toBrazilTimestamp(form.createdAt),
    updatedAt: toBrazilTimestamp(form.updatedAt),
  };
}
