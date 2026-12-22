import { messageFixture } from './testing/message-fixtures';
import { confirmationWithoutSending, messageWasSent } from './testing/message-assertions';

describe('message confirmation', () => {
  it.each(['schools', 'trainings'] as const)('asks before notifying %s', async (audience) => {
    const fixture = await messageFixture(audience);
    fixture.component.openConfirmation();
    confirmationWithoutSending(fixture);
  });
  it('sends only after confirmation', async () => {
    const fixture = await messageFixture('schools');
    fixture.component.openConfirmation();
    fixture.component.send();
    messageWasSent(fixture);
  });
  it('keeps the confirmation open and prevents editing while sending', async () => {
    const state = await messageFixture('schools');
    state.component.openConfirmation();
    state.component.send();
    state.fixture.detectChanges();
    await state.fixture.whenStable();
    state.fixture.detectChanges();
    expect(
      (state.fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement).readOnly,
    ).toBe(true);
    expect(state.fixture.nativeElement.querySelector('app-modal')).toBeTruthy();
    const request = state.http.expectOne('/api/schools/7/messages');
    request.flush(null);
    state.fixture.detectChanges();
    expect(state.fixture.nativeElement.querySelector('app-modal')).toBeNull();
    state.http.verify();
  });
});
