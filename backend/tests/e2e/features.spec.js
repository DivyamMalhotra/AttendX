const { test, expect } = require('@playwright/test');

/** Signs in as a user of the E2E college in its own browser window. */
async function signIn(browser, email) {
  const page = await (await browser.newContext()).newPage();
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

test('a student raises a helpdesk ticket, the clerk is told at once, and the reply reaches the student', async ({ browser }) => {
  const student = await signIn(browser, 's1@e2e.edu');
  const clerk = await signIn(browser, 'accounts.clerk@e2e.edu');
  await open(clerk, 'helpdesk');

  await open(student, 'helpdesk');
  await student.click('#raiseTicket');
  await student.selectOption('.modal [name=category]', 'fees');
  await student.fill('.modal [name=subject]', 'Receipt not downloading');
  await student.fill('.modal [name=body]', 'The receipt button does nothing.');
  await confirm(student);
  await expect(student.locator('#mainContent h1')).toContainText('Receipt not downloading');

  // the clerk's open page updates by itself, no reload
  await expect(clerk.getByRole('link', { name: 'Receipt not downloading' })).toBeVisible();
  await clerk.getByRole('link', { name: 'Receipt not downloading' }).click();
  await clerk.fill('#reply', 'Fixed. Please try again.');
  await clerk.click('#sendReply');
  await expect(student.locator('#thread')).toContainText('Fixed. Please try again.');
  await clerk.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(clerk.locator('.page-header-row')).toContainText('Resolved');

  await open(student, 'notifications');
  await expect(student.locator('#mainContent')).toContainText('Reply on ticket #1');
});

test('the exam cell does not receive a fees ticket, and the student forecast loads', async ({ browser }) => {
  const exam = await signIn(browser, 'exam.cell@e2e.edu');
  await open(exam, 'helpdesk');
  await expect(exam.locator('#mainContent')).toContainText('No tickets here.');
  expect((await exam.request.get('/api/admin/surveys')).status()).toBe(403);

  const student = await signIn(browser, 's1@e2e.edu');
  await open(student, 'insights');
  await expect(student.locator('#mainContent')).toContainText('Data Structures');
  await expect(student.locator('canvas')).toHaveCount(2);
  await expect(student.locator('[data-retry]')).toHaveCount(0);
});

test('anonymous feedback: the HOD opens a survey, three students answer, comments then appear', async ({ browser }) => {
  test.setTimeout(90000);
  const hod = await signIn(browser, 'hod.cse@e2e.edu');
  await open(hod, 'surveys');
  await hod.click('#newSurvey');
  await confirm(hod);
  await expect(hod.getByRole('link', { name: 'Mid-semester feedback' })).toBeVisible();

  for (const email of ['s1@e2e.edu', 's2@e2e.edu', 's3@e2e.edu']) {
    const student = await signIn(browser, email);
    await open(student, 'feedback');
    // the college has two subjects: answer them one after the other
    for (const done of [1, 2]) {
      await student.getByRole('button', { name: 'Give feedback' }).first().click();
      await student.fill('.modal [name=comment]', `Comment from ${email}`);
      await confirm(student);
      await expect(student.getByText('Done', { exact: true })).toHaveCount(done);
    }
    await expect(student.locator('#mainContent')).toContainText('You have rated every subject');
  }
  await open(hod, 'surveys');
  await hod.getByRole('link', { name: 'Results' }).first().click();
  await expect(hod.locator('#mainContent')).toContainText('3 answers');
  await expect(hod.locator('#mainContent')).toContainText('Comment from s2@e2e.edu');
  await expect(hod.locator('canvas')).toHaveCount(2);
  expect(await hod.locator('#mainContent').innerText()).not.toMatch(/Student 1|E2E101/);
});

test('placement: the HOD posts an opening, a student applies, and sees the new status', async ({ browser }) => {
  const hod = await signIn(browser, 'hod.cse@e2e.edu');
  await open(hod, 'placement');
  await hod.click('#postOpening');
  await hod.fill('.modal [name=company]', 'Globex');
  await hod.fill('.modal [name=title]', 'Data Analyst');
  await hod.fill('.modal [name=minAttendance]', '0');
  await hod.fill('.modal [name=deadline]', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await confirm(hod);
  await expect(hod.getByRole('link', { name: /Globex/ })).toBeVisible();

  const student = await signIn(browser, 's1@e2e.edu');
  await open(student, 'placement');
  await student.getByRole('button', { name: 'Apply', exact: true }).click();
  await confirm(student);
  await expect(student.locator('#mainContent')).toContainText('Your application: Applied');

  await hod.getByRole('link', { name: 'Applicants' }).first().click();
  await hod.getByRole('button', { name: 'Shortlisted' }).click();
  await hod.fill('.modal [name=note]', 'Test on Friday');
  await confirm(hod);
  await expect(hod.locator('#mainContent')).toContainText('Applied → Shortlisted');

  await open(student, 'placement');
  await student.getByRole('tab', { name: 'My applications' }).click();
  await expect(student.locator('#mainContent')).toContainText('Test on Friday');
});
