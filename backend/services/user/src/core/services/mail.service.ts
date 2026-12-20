import { Injectable, Logger } from "@nestjs/common";

export type SendMailParams = {
	receiver: string;
	subject: string;
	content: string;
};

@Injectable()
export class MailService {
	private readonly logger = new Logger(MailService.name);

	async sendMail({ receiver, subject, content }: SendMailParams) {
		this.logger.log(
			`[MAIL SERVICE] To: ${receiver} | Subject: ${subject} | Content: ${content}`,
		);
		return true;
	}
}
