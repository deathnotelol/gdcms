import { WORKFLOW_EN_TRANSLATIONS } from '../../frontend/src/lib/workflow-translations';

const EMPTY_STATE_KEY = 'ထပ်မံထည့်ရန် ခွင့်ပြုထားသော အသုံးပြုသူ မရှိပါ';

describe('administrative correction empty state copy', () => {
  it('states the Department scope and both eligible roles', () => {
    expect(WORKFLOW_EN_TRANSLATIONS[EMPTY_STATE_KEY]).toBe(
      'No eligible additional Officers or Staff are available in this Department.',
    );
  });
});
