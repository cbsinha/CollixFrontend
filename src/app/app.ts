import { Component } from '@angular/core';

type ChatMessage = {
  author: string;
  initials: string;
  time: string;
  text: string;
  own?: boolean;
};

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  assistantOpen = true;
  activeChannel = 'general';
  messageDraft = '';

  readonly channels = [
    { name: 'general', unread: 0 },
    { name: 'design', unread: 2 },
    { name: 'development', unread: 0 },
    { name: 'resources', unread: 0 },
  ];

  readonly initialMessages: ChatMessage[] = [
    {
      author: 'Maya Chen',
      initials: 'MC',
      time: '09:32',
      text: 'Morning team! I pushed the latest onboarding flow. Would love a second pair of eyes on the empty states.',
    },
    {
      author: 'Arjun Mehta',
      initials: 'AM',
      time: '09:36',
      text: 'Just checked it — the hierarchy feels much clearer now. The invite step is looking especially good.',
    },
    {
      author: 'You',
      initials: 'YO',
      time: '09:41',
      text: 'Agreed. Let’s keep the first-run experience focused and avoid introducing too many options at once.',
      own: true,
    },
  ];

  messages = [...this.initialMessages];

  get channelTitle(): string {
    return `# ${this.activeChannel}`;
  }

  selectChannel(channel: string): void {
    this.activeChannel = channel;
  }

  toggleAssistant(): void {
    this.assistantOpen = !this.assistantOpen;
  }

  updateDraft(event: Event): void {
    this.messageDraft = (event.target as HTMLInputElement).value;
  }

  sendMessage(): void {
    const text = this.messageDraft.trim();
    if (!text) return;

    this.messages = [
      ...this.messages,
      {
        author: 'You',
        initials: 'YO',
        time: new Intl.DateTimeFormat('en', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date()),
        text,
        own: true,
      },
    ];
    this.messageDraft = '';
  }
}
