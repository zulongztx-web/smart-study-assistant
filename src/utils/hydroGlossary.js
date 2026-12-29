/**
 * 工程专业术语汉化与净化统一出口（兼容旧引用，底层由多工科学科自适应引擎 engineeringGlossary 驱动）
 */

import {
  ENGINEERING_DISCIPLINES,
  DISCIPLINE_LIST,
  getDisciplineMeta,
  detectEngineeringDiscipline,
  buildDisciplinePromptSpec,
  purifyEngineeringChinese,
  sanitizeEngineeringPayload
} from './engineeringGlossary';

export {
  ENGINEERING_DISCIPLINES,
  DISCIPLINE_LIST,
  getDisciplineMeta,
  detectEngineeringDiscipline,
  buildDisciplinePromptSpec
};

export const HYDRO_TRANSLATION_SPEC_PROMPT = buildDisciplinePromptSpec('general_engineering');

/**
 * 默认使用学科自动识别（支持传入 { discipline } 强制指定当前文档所属工科专业，杜绝跨专业串词）
 */
export function purifyToStandardChinese(input, options = { discipline: 'auto' }) {
  return purifyEngineeringChinese(input, options);
}

export function sanitizeWorkbenchPayload(value, optionsOrKey = { discipline: 'auto' }) {
  if (typeof optionsOrKey === 'string') {
    return sanitizeEngineeringPayload(value, { discipline: 'auto' }, optionsOrKey);
  }
  return sanitizeEngineeringPayload(value, optionsOrKey || { discipline: 'auto' }, '');
}
