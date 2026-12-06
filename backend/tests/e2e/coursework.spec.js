const { test, expect } = require('@playwright/test');

async function signIn(browser, email) {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await page.goto('/');
  await page.fill('#collegeCode', 'E2E');
  await page.click('#continueBtn');
  await page.waitForURL('**/login.html');
  await page.fill('#email', email);
  await page.fill('#password', 'Passw0rd1');
  await page.click('#signInBtn');
  await page.waitForURL(/(student|hod|admin|teacher)\.html/);
  return page;
}
const open = async (page, route) => {
  await page.goto(`${page.url().split('#')[0]}#${route}`);
  await expect(page.locator('#mainContent h1').first()).toBeVisible();
};
const confirm = page => page.locator('.modal [data-confirm]').last().click();
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

test('an assignment goes from the subject teacher to the class, the student submits, and the teacher grades it', async ({ browser }) => {
  const teacher = await signIn(browser, 't1@e2e.edu');          // teaches Data Structures
  const other = await signIn(browser, 't2@e2e.edu');            // teaches Operating Systems
  const student = await signIn(browser, 's1@e2e.edu');

  await open(teacher, 'assignments');
  await teacher.getByRole('button', { name: 'New assignment' }).click();
  await teacher.fill('.modal [name=title]', 'Linked list lab');
  await teacher.fill('.modal [name=deadline]', '2099-01-01T10:00');
  await teacher.setInputFiles('.modal [name=file]', file('brief.txt', 'Do the lab.'));
  await confirm(teacher);
  await expect(teacher.locator('#mainContent')).toContainText('Linked list lab');

  await open(student, 'assignments');
  const card = student.locator('.card', { hasText: 'Linked list lab' });
  await card.getByRole('button', { name: 'Submit work' }).click();
  await student.setInputFiles('.modal input[type=file]', file('answer.txt', 'my answer'));
  await confirm(student);
  await expect(student.locator('.card', { hasText: 'Linked list lab' })).toContainText('Submitted');

  // the subject's teacher sees it: waiting count, the student's row and their file
  await open(teacher, 'assignments');
  await expect(teacher.locator('tr', { hasText: 'Linked list lab' })).toContainText('1 to grade');
  await teacher.locator('tr', { hasText: 'Linked list lab' }).getByRole('link', { name: 'Review' }).click();
  const row = teacher.locator('tr', { hasText: 'Student 1' });
  await expect(row).toContainText('Submitted');
  const [download] = await Promise.all([teacher.waitForEvent('download'), row.getByRole('button', { name: 'answer.txt' }).click()]);
  expect(download.suggestedFilename()).toContain('submission-Linked list lab');

  await row.getByRole('button', { name: 'Grade' }).click();
  await teacher.fill('.modal [name=marks]', '8');
  await teacher.fill('.modal [name=feedback]', 'Good work');
  await confirm(teacher);
  await expect(teacher.locator('tr', { hasText: 'Student 1' })).toContainText('Graded');
  await teacher.getByRole('button', { name: /Release/ }).click();
  await expect(teacher.getByRole('button', { name: /Release/ })).toHaveCount(0);

  await open(student, 'assignments');
  await expect(student.locator('.card', { hasText: 'Linked list lab' })).toContainText('8/10');

  // another subject's teacher does not see it
  await open(other, 'assignments');
  await expect(other.locator('#mainContent')).not.toContainText('Linked list lab');
});

test('a teacher shares study material and the class can download it', async ({ browser }) => {
  const teacher = await signIn(browser, 't1@e2e.edu');
  const student = await signIn(browser, 's1@e2e.edu');
  await open(teacher, 'materials');
  await teacher.getByRole('button', { name: 'Upload material' }).click();
  await teacher.fill('.modal [name=title]', 'Unit 1 notes');
  await teacher.setInputFiles('.modal [name=file]', file('unit1.txt', 'notes'));
  await confirm(teacher);
  await expect(teacher.locator('#mainContent')).toContainText('Unit 1 notes');

  await open(student, 'materials');
  const row = student.locator('tr', { hasText: 'Unit 1 notes' });
  await expect(row).toBeVisible();
  const [download] = await Promise.all([student.waitForEvent('download'), row.getByRole('button', { name: 'Download' }).click()]);
  expect(download.suggestedFilename()).toContain('Unit 1 notes');

  await open(teacher, 'materials');
  await teacher.locator('tr', { hasText: 'Unit 1 notes' }).getByRole('button', { name: 'Remove' }).click();
  await confirm(teacher);
  await expect(teacher.locator('#mainContent')).not.toContainText('Unit 1 notes');
});
