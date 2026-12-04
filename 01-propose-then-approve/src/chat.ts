export interface Reply {
  threadId: string;
  text: string;
}

export interface Chat {
  postReply(threadId: string, text: string): void;
  readonly replies: readonly Readonly<Reply>[];
}

export function createChat(): Chat {
  const replies: Reply[] = [];
  return {
    postReply(threadId, text) {
      replies.push({ threadId, text });
    },
    get replies() {
      return replies.map((r) => Object.freeze({ ...r }));
    },
  };
}
