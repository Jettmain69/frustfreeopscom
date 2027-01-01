import { describe, expect, it, vi } from 'vitest';
import { afterApprovalStep, savePreferredChoice } from './completion-preference';

describe('post-approval Preferred Workers', () => {
  it('offers the question to Pro clients only', () => {
    expect(afterApprovalStep('pro', 'worker')).toBe('preferred');
    expect(afterApprovalStep('free', 'worker')).toBe('done');
    expect(afterApprovalStep(undefined, 'worker')).toBe('done');
    expect(afterApprovalStep('pro', null)).toBe('done');
  });
  it('Yes saves the assigned worker before confirming', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    expect(await savePreferredChoice(true, 'worker', save)).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('worker');
  });
  it('No neither adds nor removes a previously saved worker', async () => {
    const save = vi.fn();
    expect(await savePreferredChoice(false, 'worker', save)).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });
  it('does not report success when saving fails, and permits retry', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('Save failed')).mockResolvedValueOnce(undefined);
    await expect(savePreferredChoice(true, 'worker', save)).rejects.toThrow('Save failed');
    expect(await savePreferredChoice(true, 'worker', save)).toBe(true);
  });
  it('never saves without an assigned worker', async () => {
    const save = vi.fn();
    await expect(savePreferredChoice(true, null, save)).rejects.toThrow('No assigned professional');
    expect(save).not.toHaveBeenCalled();
  });
});