import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const origin = 'http://127.0.0.1:5173/gesture-drone-sim/';

async function waitForServer(child) {
  const started = Date.now();
  while (Date.now() - started < 40_000) {
    try {
      const response = await fetch(origin);
      if (response.ok) return;
    } catch {
      /* booting */
    }
    if (child.exitCode != null) throw new Error('dev server exited');
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('dev server did not start');
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { stdio: 'inherit' });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
  });
}

async function climb(page) {
  await page.getByTestId('hud').waitFor();
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(
    () => Number(document.querySelector('[data-testid="altitude"]')?.textContent ?? '0') > 2.15,
    null,
    { timeout: 10_000 },
  );
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('KeyW');
}

const server = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173'], {
  stdio: 'ignore',
});

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist'],
});

try {
  await waitForServer(server);
  await mkdir('docs', { recursive: true });
  await rm('docs/raw', { recursive: true, force: true });
  await mkdir('docs/raw', { recursive: true });

  const still = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await still.goto(`${origin}?shot=1`, { waitUntil: 'domcontentloaded' });
  await still.getByRole('heading', { name: '손끝으로 날리는 드론' }).waitFor();
  await still.waitForTimeout(1000);
  await still.screenshot({ path: 'docs/menu.png' });
  await still.getByRole('button', { name: '링 코스' }).click();
  await climb(still);
  await still.waitForTimeout(900);
  await still.screenshot({ path: 'docs/hero.png' });
  await still.keyboard.up('KeyW');
  await still.close();

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: 'docs/raw', size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  await page.goto(`${origin}?shot=1`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: '손끝으로 날리는 드론' }).waitFor();
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: '링 코스' }).click();
  await climb(page);
  await page.waitForTimeout(2600);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(400);
  const video = page.video();
  await context.close();
  const webm = video ? await video.path() : null;
  if (!webm) throw new Error('no video');
  await ffmpeg([
    '-y',
    '-i',
    webm,
    '-vf',
    'fps=10,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=40:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
    'docs/demo.gif',
  ]);
  await rm('docs/raw', { recursive: true, force: true });
  console.log('wrote docs/hero.png docs/menu.png docs/demo.gif');
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
