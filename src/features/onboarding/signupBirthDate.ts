export function getSignupBirthDateStatus(
  birthDatePrefix: string,
  genderCode: string,
  today = new Date(),
) {
  if (!/^\d{6}$/.test(birthDatePrefix) || !/^[1-4]$/.test(genderCode)) {
    return "incomplete";
  }

  const century = /^[12]$/.test(genderCode) ? 1900 : 2000;
  const year = century + Number(birthDatePrefix.slice(0, 2));
  const month = Number(birthDatePrefix.slice(2, 4));
  const day = Number(birthDatePrefix.slice(4, 6));
  const birthDate = new Date(year, month - 1, day);
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();
  const birthdayPending =
    month > todayMonth || (month === todayMonth && day > todayDay);

  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day ||
    year > todayYear ||
    (year === todayYear && birthdayPending)
  ) {
    return "invalid";
  }

  const age = todayYear - year - Number(birthdayPending);
  return age < 14 ? "underage" : "eligible";
}
