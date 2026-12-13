import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameBudget } from '../src/render/frame-budget.js';

test('sustained misses lower only the render scale, with slower recovery',()=>{
  const budget = new FrameBudget();
  const frames=(count,ms)=>{for(let i=0;i<count;i++)budget.sample(ms);};
  frames(5,500);
  frames(110,16);
  frames(3,100);
  assert.equal(budget.scale,1);
  frames(60,34);
  assert.equal(budget.scale,.85);
  frames(150,34);
  assert.equal(budget.scale,.7);
  frames(400,16);
  assert.equal(budget.scale,.7);
  frames(1300,16);
  assert.equal(budget.scale,1);
});
