import { expect, it } from 'vitest';
import { CommandRecorder, playsAlike, storedPlaysAlike } from '../../src/replay/CommandRecorder';

it('keeps what the match was set up with, so that a replay plays the same one', () => {
  const recorder = new CommandRecorder();
  const setup = { map: 3, minerals: 200, win: 'destroy', survival: false, plan: '12-pool/' };
  recorder.startRecording(7, 2, 1, setup);
  expect(CommandRecorder.fromJSON(recorder.toJSON())).toEqual({ version: 2, rules: expect.any(String), seed: 7, difficulty: 2, faction: 1, setup, frames: [] });
});

it('tells a replay of these rules from one of other rules', () => {
  const recorder = new CommandRecorder();
  const data = CommandRecorder.fromJSON(recorder.toJSON());
  expect(playsAlike(data)).toBe(true);
  expect(playsAlike({ ...data, rules: 'other' })).toBe(false);
  expect(playsAlike({ ...data, rules: undefined })).toBe(false);
  expect(storedPlaysAlike('not a replay')).toBe(false);
});
