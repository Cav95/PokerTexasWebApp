import { request, withMessage } from './api.js';

document.getElementById('login-form').addEventListener(
  'submit',
  withMessage(async () => {
    await request('POST', '/api/session', { nickname: document.getElementById('nickname').value });
    window.location.assign('/lobby');
  }),
);
