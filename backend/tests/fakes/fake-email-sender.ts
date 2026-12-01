import type { IEmailSender } from '../../src/adapters/email.adapter.js';

export interface SentEmail {
    to: string;
    link: string;
}

// замість відправки запам'ятовує листи, щоб тест міг їх перевірити
export class FakeEmailSender implements IEmailSender {
    readonly sent: SentEmail[] = [];

    async sendPasswordReset(to: string, link: string): Promise<void> {
        this.sent.push({ to, link });
    }
}
