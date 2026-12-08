import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import app from '../app.js';
import pool from '../db/pool.js';
const agent = request.agent(app);
const testEmail = 'taskflow-test@example.com';
beforeAll(async () => {
 await pool.query('DELETE FROM tasks');
 await pool.query('DELETE FROM users');
});
afterAll(async () => {
 await pool.query('DELETE FROM tasks');
 await pool.query('DELETE FROM users');
 try {
 await pool.query('DELETE FROM user_sessions');
 } catch {
 // Таблица появится после первого использования сессии.
 }
 await pool.end();
});
describe('TaskFlow API', () => {
 test('GET /api/health возвращает ok', async () => {
 const response = await request(app).get('/api/health');
 expect(response.status).toBe(200);
 expect(response.body.status).toBe('ok');
 expect(response.body.database).toBe('connected');
 });
 test('регистрация создает пользователя и сессию', async () => {
 const response = await agent
 .post('/api/auth/register')
 .send({
 name: 'Test Student',
 email: testEmail,
 password: 'password123',
 });
 expect(response.status).toBe(201);
 expect(response.body.email).toBe(testEmail);
 expect(response.headers['set-cookie']).toBeDefined();
 });
 test('вход работает после выхода', async () => {
 await agent.post('/api/auth/logout').expect(204);
 const response = await agent
 .post('/api/auth/login')
 .send({
 email: testEmail,
 password: 'password123',
 });
 expect(response.status).toBe(200);
 expect(response.body.email).toBe(testEmail);
 });
 test('авторизованный пользователь получает задачи', async () => {
 const response = await agent.get('/api/tasks');
 expect(response.status).toBe(200);
 expect(Array.isArray(response.body)).toBe(true);
 });
 test('авторизованный пользователь создает задачу', async () => {
 const response = await agent
 .post('/api/tasks')
 .send({
 title: 'Проверить тесты',
 project: 'TaskFlow',
 status: 'В работе',
 priority: 'Высокий',
 dueDate: '2026-10-01',
 });
 expect(response.status).toBe(201);
 expect(response.body.title).toBe('Проверить тесты');
 });
 test('неверные данные задачи возвращают 400', async () => {
 const response = await agent
 .post('/api/tasks')
 .send({
 title: '',
 project: 'TaskFlow',
 status: 'Неизвестно',
 priority: 'Высокий',
 });
 expect(response.status).toBe(400);
 expect(response.body.message).toBeTruthy();
 });
 test('пользователь не может получить чужую задачу по UUID', async () => {
  // Создаем задачу для текущего пользователя (agent уже авторизован)
  const createResponse = await agent
    .post('/api/tasks')
    .send({
      title: 'Моя личная задача',
      project: 'TaskFlow',
      status: 'В работе',
      priority: 'Высокий',
      dueDate: '2026-10-01',
    });
  expect(createResponse.status).toBe(201);
  const myTaskId = createResponse.body.id;

  // Создаем второго пользователя через отдельный agent (без cookie первого)
  const secondAgent = request.agent(app);
  const registerResponse = await secondAgent
    .post('/api/auth/register')
    .send({
      name: 'Second Student',
      email: 'taskflow-second@example.com',
      password: 'password123',
    });
  expect(registerResponse.status).toBe(201);

  // Второй пользователь пытается получить задачу первого
  const response = await secondAgent.get(`/api/tasks/${myTaskId}`);
  expect(response.status).toBe(404);
});
});