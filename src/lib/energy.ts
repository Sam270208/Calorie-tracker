// Energy units. Active energy is stored in kcal, because that is what every
// device records underneath and what the intake and expenditure numbers use.
// It is shown in kilojoules, the unit Apple Health uses on an Australian phone.
export const KJ_PER_KCAL = 4.184;

export const kcalToKj = (kcal: number) => kcal * KJ_PER_KCAL;
