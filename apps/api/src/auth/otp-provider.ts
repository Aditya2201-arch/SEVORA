export interface OtpProvider {
  send(phone: string, code: string): Promise<void>;
}

export class TestOtpProvider implements OtpProvider {
  async send(): Promise<void> {
    return;
  }
}
