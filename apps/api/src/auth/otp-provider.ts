export interface OtpProvider {
  send(phone: string, code: string): Promise<void>;
}

export class TestOtpProvider implements OtpProvider {
  async send(): Promise<void> {
    return;
  }
}

export class TwilioOtpProvider implements OtpProvider {
  private readonly accountSid: string;
  private readonly authToken: string;
  private readonly fromNumber: string;

  constructor() {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    if (!accountSid || !authToken || !fromNumber) {
      throw new Error("Twilio OTP delivery requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER");
    }
    this.accountSid = accountSid;
    this.authToken = authToken;
    this.fromNumber = fromNumber;
  }

  async send(phone: string, code: string): Promise<void> {
    const body = new URLSearchParams({
      To: phone,
      From: this.fromNumber,
      Body: `Your SEVORA verification code is ${code}. It expires in 5 minutes.`,
    });
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      },
    );
    if (!response.ok) {
      throw new Error(`Twilio could not deliver the verification code (HTTP ${response.status})`);
    }
  }
}
