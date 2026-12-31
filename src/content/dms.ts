import type { Trait } from './industry';
import type { Tone } from './relations';

/**
 * Everything said in DMs. Placeholders: {you} (your alias), {song} (their latest),
 * {genre}, {beat}, {other}, {time}, {place}, {hit} (a song of theirs on your beat).
 * Your lines come in five tones; which one lands depends on the artist's personality.
 */

/** Things you can bring up. */
export type TopicId = 'hello' | 'chat' | 'work' | 'intro' | 'advice' | 'credit' | 'peace';

export const TOPICS: Record<TopicId, { label: string; lines: Record<Tone, string[]> }> = {
  hello: {
    label: 'Say hello',
    lines: {
      real: ['"{song}" got me through a rough week. Just wanted to say thank you.', 'I make beats on Eastside. "{song}" is the reason I started taking {genre} seriously.'],
      hype: ['"{song}" is the best thing out right now and it is not close.', 'You are running {genre} this year. Everybody else is renting.'],
      funny: ['I played "{song}" so loud my landlord knows the hook.', 'My neighbor asked who is singing. I said me. Please confirm if anyone calls.'],
      direct: ['Producer from Eastside. I have three {genre} beats that fit you. Want them?', 'I make {genre} beats. You make {genre} songs. We should talk.'],
      chill: ['"{song}". Yeah.', 'Good record. That is all.'],
    },
  },
  chat: {
    label: 'Just talk',
    lines: {
      real: ['How are you holding up? You have been working nonstop.', 'Made something I am proud of today. That does not happen every day.', 'Do you ever listen back to your first songs? I tried last night. Rough.'],
      hype: ['Heard "{song}" out of three different cars today. You are everywhere.', 'Whatever you are doing, do not stop. Nobody sounds like you.', 'Told a whole barbershop you are the best in {genre}. Nobody argued.'],
      funny: ['My laptop fan is now louder than the 808. Calling it texture.', 'Ate cereal for dinner and called it a studio budget. How are you?', 'Exported the wrong file and it was better. I am taking full credit.'],
      direct: ['What are you working on? I have time this week.', 'New drums done. I want to know what tempo you are writing at.', 'Which is it, album or singles? I am planning my month.'],
      chill: ['You up?', 'Quiet night. Good night for music.', 'Rain on the window, loop on repeat.'],
    },
  },
  work: {
    label: 'Ask for a session',
    lines: {
      real: ['I would love to make something with you, start to finish. Just us and a beat.', 'I think we would make something honest together. Want to try a session?'],
      hype: ['You on one of my beats would end the conversation. Let us lock in.', 'Give me three hours with you and we leave with a hit.'],
      funny: ['Come make a song. I have snacks and one working chair.', 'Session at my expense. Results at your expense.'],
      direct: ['One session, one song. When are you free?', 'I have a beat for you. Three hours, we finish it. Yes or no?'],
      chill: ['Session?', 'Come through sometime. No pressure, just music.'],
    },
  },
  intro: {
    label: 'Ask for an introduction',
    lines: {
      real: ['You know everybody. Is there someone you think I should meet?', 'I am trying to meet good people, not just big names. Anyone come to mind?'],
      hype: ['A word from you opens any door in Bayport. Would you put my name in?', 'One text from you and I am in the room. Who should I meet?'],
      funny: ['I need friends who are not my laptop. Got any spare ones?', 'Trade you: one introduction for one free snare.'],
      direct: ['Who do you know that needs a producer?', 'Connect me with one artist. I will make you look good.'],
      chill: ['Anyone I should know?', 'If someone needs beats, I am around.'],
    },
  },
  advice: {
    label: 'Ask for advice',
    lines: {
      real: ['I keep getting stuck on the same thing. How did you get past it?', 'What do you wish someone had told you when you started?'],
      hype: ['Nobody mixes like you. What is the secret?', 'Your drums are unfair. Teach me one thing.'],
      funny: ['Is the snare supposed to hurt? Asking for my ears.', 'I put reverb on everything. How much trouble am I in?'],
      direct: ['Listen to this and tell me the one thing you would fix.', 'What should I practice this week?'],
      chill: ['Any tips?', 'Been studying your stuff. What am I missing?'],
    },
  },
  credit: {
    label: 'Bring up the missing credit',
    lines: {
      real: ['"{hit}" sounds amazing, and I am proud of it. My name is missing on it though. Can we fix that?', 'I am sure it was an accident, but I am not credited on "{hit}". It matters to me.'],
      hype: ['"{hit}" is huge, congratulations. Put my name next to yours and it is perfect.', 'People keep asking who made the beat on "{hit}". Let us tell them.'],
      funny: ['Whoever produced "{hit}" is a genius. Shame nobody knows it was me.', 'Looked for my name on "{hit}". Found the engineer\'s dog, not me.'],
      direct: ['I made the beat on "{hit}" and the license says I get credited. Please add it this week.', '"{hit}" is missing my credit. How fast can you fix it?'],
      chill: ['Credit on "{hit}"?', 'Small thing. My name is not on "{hit}".'],
    },
  },
  peace: {
    label: 'Make peace',
    lines: {
      real: ['This got out of hand and part of that is on me. I am sorry.', 'I do not want to be on bad terms with you. Can we start over?'],
      hype: ['You are too good for us to be arguing. Let us get back to music.', 'The city is better when we are on the same side.'],
      funny: ['I come in peace and I brought tacos.', 'We are both too good-looking for this.'],
      direct: ['Let us end this. What do you need from me?', 'I would rather work than fight. Are we done?'],
      chill: ['We good?', 'Life is short. Peace.'],
    },
  },
};

type Voice = { good: string[]; ok: string[]; bad: string[] };

/** How each personality answers small talk and first messages. */
export const VOICES: Record<Trait, Voice> = {
  humble: {
    good: ['That honestly made my day. Thank you.', 'I needed to hear that. Really.', 'You are good people, {you}. How are you doing?'],
    ok: ['Appreciate you writing.', 'Ha, thank you. Same here.', 'Doing alright. Hope you are too.'],
    bad: ['That is a lot, but okay.', 'Not sure what to say to that.', 'Oh. Alright then.'],
  },
  flashy: {
    good: ['See, YOU get it. More people need to talk like this.', 'Correct. Save this message, frame it.', 'Finally someone in my DMs with taste.'],
    ok: ['I know. But thank you.', 'I am on a boat. Talk soon.', 'Cute. Keep going.'],
    bad: ['Do you know who you are talking to?', 'My assistant reads these and even they are bored.', 'Is that it?'],
  },
  hothead: {
    good: ['Good. Somebody who says what they mean.', 'Respect. No games, I like that.', 'You are alright, {you}. Do not make me regret saying it.'],
    ok: ['Yeah. What else.', 'Busy. But I hear you.', 'Fine.'],
    bad: ['Is this a joke to you?', 'Do not text me like that.', 'I read that twice and got madder the second time.'],
  },
  joker: {
    good: ['I laughed out loud on the bus. A child is staring at me.', 'Okay you are funny. I hate that. Text me more.', 'Screenshot sent to the group chat. You are famous there now.'],
    ok: ['Lol.', 'Heard. Who is this again? Kidding. Mostly.', 'My phone fell in soup but I read it.'],
    bad: ['Wow, did a printer write this?', 'You sound like my bank.', 'This message put my phone to sleep.'],
  },
  workaholic: {
    good: ['Good answer. In the booth until midnight, text after.', 'I like people who get to the point.', 'Same. Back to work, both of us.'],
    ok: ['Noted. Recording.', 'Busy week. Good though.', 'Okay.'],
    bad: ['I lost a take reading this.', 'I do not have time for this.', 'Is there a question in here?'],
  },
  mysterious: {
    good: ['Yes.', 'You listen differently. I noticed.', 'Hm. I like that.'],
    ok: ['Maybe.', '...', 'We will see.'],
    bad: ['Too loud.', 'No.', 'You talk a lot.'],
  },
};

/** What they say to the bigger questions. */
export const ANSWERS = {
  workYes: {
    any: ['Yeah, let us do it. When?', 'I am in. Pick a time.'],
    flashy: ['I will clear my schedule. You get one shot. When?'],
    joker: ['Yes, but I choose the snacks. When?'],
    workaholic: ['Yes. Earliest you can do?'],
    mysterious: ['Name the hour.'],
    hothead: ['Do not waste my time and we are good. When?'],
  },
  workBig: {
    any: ['Right now I only work with people I know from the charts. Keep going.', 'Send me something people are talking about and we will see.'],
    flashy: ['I like you, but my last producer has a plane. Call me when you have a hit.'],
    joker: ['My label would faint. Get one song on the chart and ask again.'],
  },
  workNo: {
    any: ['Not feeling it right now. Maybe later.', 'I am in my own head this month. Ask me again in a bit.'],
    hothead: ['No. And do not ask me like that.'],
    workaholic: ['Schedule is full. Try next week.'],
    mysterious: ['Not yet.'],
  },
  introYes: { any: ['You should know {other}. I told them you are good. Write to them.', 'Talk to {other}. Say I sent you.'], joker: ['Meet {other}. I told them you are normal, so please act normal.'], mysterious: ['{other}. They are expecting you.'] },
  introNo: { any: ['Let me think about it. I am careful with who I send around.', 'Nobody comes to mind right now.'] },
  advice: {
    any: ['Turn everything down and start from the drums. If the drums work, the song works.', 'Mute one thing. If you do not miss it, delete it.', 'Finish more. Your tenth bad beat teaches you more than one perfect loop.', 'Check it on your phone speaker. If it dies there, it is dead.'],
    mysterious: ['Listen to the room, not the speakers.'],
    workaholic: ['One beat a day for a month. Then ask me again.'],
    joker: ['Step one, stop putting reverb on the 808. There is no step two.'],
  },
  adviceNo: { any: ['Ask me when I am not in the middle of a mix.', 'If I tell you, I have to charge you.'] },
  creditYes: { any: ['You are right, my bad. Updated it just now.', 'My manager uploaded it. Fixed, your name is on there.'], flashy: ['Fine, fine. You are on it. Do not say I never did anything for you.'], joker: ['The dog has been removed. You are on it now. Sorry about that.'], hothead: ['Should have said something sooner. It is fixed.'] },
  creditNo: { any: ['My manager handles that, not me.', 'I bought the beat. I do not see the problem.'], flashy: ['People stream it because of me. Relax.'], hothead: ['You got paid. What else do you want?'] },
  peaceYes: { any: ['Alright. Clean slate.', 'I was tired of it anyway. We are good.'], joker: ['Accepted. The tacos did it.'], hothead: ['Fine. But I remember things.'], mysterious: ['It is over.'] },
  peaceNo: { any: ['Not yet.', 'You do not get to decide when it is over.'], hothead: ['Delete my number.'], flashy: ['You need me more than I need you.'] },
  gift: { any: ['You sent me dinner?? You did not have to do that. Thank you.', 'Food just showed up with your name on it. You are a good one.'], flashy: ['Dinner? Sweet. I usually fly to dinner. But sweet.'], joker: ['I ate it before reading who sent it. Thank you, mystery hero.'], mysterious: ['It was warm. Thank you.'], workaholic: ['I forgot to eat today. Thank you.'] },
  shoutOut: { any: ['Saw your post. Thank you for that.', 'You did not have to say that in public. I appreciate it.'], flashy: ['Reposted. Obviously.'], joker: ['My mom liked your post. You are in the family now.'] },
  songOut: { any: ['It is out! Look at us.', '"{hit}" is live. Proud of this one.'], mysterious: ['It is in the world now.'], workaholic: ['"{hit}" is out. When do we make the next one?'] },
  slow: { any: ['When is "{hit}" coming out? I thought we were doing this.', 'Been a month and "{hit}" is still on your laptop. What is going on?'] },
  leak: { any: ['I got tired of waiting, so I put "{hit}" out myself. You still get something, just less.'] },
  noShow: { any: ['I came to the session and you were not there. Not cool.', 'Waited an hour for you, {you}. An hour.'], hothead: ['Nobody leaves ME waiting. Remember that.'], joker: ['I performed the whole song for an empty chair. The chair cried.'], mysterious: ['I was there. You were not.'] },
  cancel: { any: ['Alright. Next time then.', 'Okay, thanks for telling me.'], hothead: ['Unreal.'], flashy: ['Do you know what it takes to free up my day?'] },
  remind: { any: ['See you at {time}, {place}.', 'Still on for {time}, {place}?'], mysterious: ['{time}.'], joker: ['{time}, {place}. I am already lost.'] },
  afterGood: { any: ['Still have that song in my head. Good session.', 'I played it to my people. They went quiet. That is good.'], mysterious: ['That was something.'], flashy: ['We are dangerous together. Do not work with anyone else. Kidding. Kind of.'] },
  afterBad: { any: ['Not our best day. It happens.', 'Next time let us plan a bit more.'], hothead: ['That could have been a lot better.'] },
  meet: { any: ['Good meeting you at Midtown Sound. Stay in touch.', 'You are the one from the lounge, right? Good talk.'], mysterious: ['The lounge. I remember.'] },
  hi: { any: ['{other} told me about you. What is good?', '{other} says you make real beats. Nice to meet you.'] },
  // Your label. {label} is its name.
  meetYes: { any: ['{label}? Okay, I am curious. {time}, your studio.', 'Sure, let us talk. {time} works.'], flashy: ['A label? For me? {time}. Have snacks.'], hothead: ['I will hear you out. {time}. Do not make me wait.'], mysterious: ['{time}. I will be there.'], joker: ['Finally someone with bad taste. {time}, see you there.'] },
  meetNo: { any: ['Thanks, but I am looking for something bigger than {label}.', 'Not right now. Put out something people talk about and ask me again.'], flashy: ['{label}? Never heard of it. That is the problem.'], hothead: ['No. I have seen how small labels end.'], joker: ['I asked my horoscope about {label}. It laughed.'] },
  remindMeet: { any: ['On my way to your studio. {time}, right?', 'Still good for {time}?'], mysterious: ['{time}.'], joker: ['{time} at your place. I am bringing a lawyer. It is my cousin.'] },
  noShowMeet: { any: ['I stood in your studio and you were not there. Is that how you run a label?'], hothead: ['You invite me and then you do not show up? Forget it.'] },
  wantRelease: { any: ['When is my next song coming out? It has been a while.', 'People keep asking when I drop something. What do I tell them?'], workaholic: ['I make songs. You put them out. Only one of us is working.'], hothead: ['Am I signed or am I in storage?'], joker: ['My last song is old enough to walk. New one when?'], mysterious: ['It has been quiet. Too quiet.'] },
  wantAttention: { any: ['Haven\'t heard from you in weeks. Everything good?', 'Do you still know I am on {label}?'], flashy: ['Your favorite artist here. Remember me?'], hothead: ['You only call when you need something. Now you don\'t even do that.'], joker: ['Hi, I am new here. I signed a while ago. What is your name again?'] },
  wantMoney: { any: ['I am a lot bigger than when I signed. My deal should be too.', 'I looked at my statement and at my numbers. We need to talk.'], flashy: ['I sell out rooms and I still take the bus. Fix that.'], humble: ['I hate to ask, but the deal does not feel right any more.'], hothead: ['I make you all this money and I get what?'] },
  brokenPromise: { any: ['You said there would be a release by now. You said it.', 'So that promise was just words.'], hothead: ['You lied to me. I do not forget that.'] },
  heard: { any: ['Okay. Thank you for listening.', 'That is all I needed to hear.'], flashy: ['See? That is how you treat a star.'], hothead: ['Good. Then we are good.'], mysterious: ['Good.'] },
  notHeard: { any: ['I see. Okay.', 'Not what I hoped for.'], hothead: ['Wow. Okay.'], flashy: ['You will regret that when I am on a billboard.'] },
  renew: { any: ['My contract runs out in a month. I would like to stay. Shall we sit down?', 'Four more weeks on the deal. Let us talk about the next one.'] },
  wontRenew: { any: ['I won\'t sign again. It is not working for me.', 'I am looking around for something else. No hard feelings.'], hothead: ['We are done when this contract is done.'] },
  leaving: { any: ['Contract is up. Thanks for everything at {label}.', 'That was it for me at {label}. Take care of yourself.'], joker: ['I am free! I mean, thank you for the lovely time at {label}.'] },
  manageYes: { any: ['Alright, you are my manager. Get me out of the house.', 'Deal. You answer the emails now.'], joker: ['Finally someone to blame.'], flashy: ['Manager! Get used to that word. Get used to the phone, too.'] },
  manageNo: { any: ['I am good without a manager for now. Maybe later.', 'I need to know you better before you handle my money.'], hothead: ['Manage me? No.'], humble: ['That is kind, but not yet.'] },
  tip: { any: ['You run a label now, right? Listen to {other} before somebody else does.', 'Do you know {other}? Hardly anyone does yet. That will change.'], joker: ['{other}. Remember who told you. I take ten percent in tacos.'], mysterious: ['{other}. Listen closely.'], flashy: ['{other} is going to be big. Not me big, but big.'] },
} satisfies Record<string, Partial<Record<Trait, string[]>> & { any: string[] }>;
export type AnswerId = keyof typeof ANSWERS;

// ---------- When they write first ----------

export type AskId = 'bought' | 'checkIn' | 'invite' | 'when' | 'freeBeat' | 'copied' | 'flaked';

type Lines = Partial<Record<Trait, string[]>> & { any: string[] };

/** What they open with, and (for the ones you answer in your own words) what you can say back. */
export const ASKS: Record<AskId, { lines: Lines; replies?: Record<Tone, string[]> }> = {
  bought: {
    lines: {
      any: ['Just picked up "{beat}". That one is different.', 'Bought "{beat}" today. Who taught you that?', '"{beat}" is mine now. Already have a hook for it.'],
      joker: ['Bought "{beat}" and now I cannot afford lunch. Hope you are happy.'],
      flashy: ['I bought "{beat}". You can tell people.'],
      mysterious: ['"{beat}". It found me.'],
      hothead: ['"{beat}" goes hard. Better be nobody else rapping on it before me.'],
    },
    replies: {
      real: ['That means a lot. I made that one on a bad day.', 'Thank you. I hope it brings something out of you.'],
      hype: ['It was waiting for somebody like you. Go crazy.', 'With your voice on it? It is over for everybody.'],
      funny: ['No refunds, not even emotional ones.', 'Congratulations on your new beat. It eats twice a day.'],
      direct: ['Good. Send me the song when it is done.', 'Need the stems or a different length? Tell me now.'],
      chill: ['Enjoy it.', 'It suits you.'],
    },
  },
  checkIn: {
    lines: {
      any: ['What are you listening to these days?', 'Be honest, is the new {genre} stuff any good?', 'Long day. How is the beat life?', 'Do you ever get tired of your own drums?'],
      joker: ['Quick question. Can a producer be sued by a neighbor? Asking for you.', 'If my next song had a kazoo, would you still know me?'],
      flashy: ['I am at a party and the DJ is terrible. Say something nice about me.', 'Two outfits, one show. Do you want photos?'],
      hothead: ['Everybody around me is a yes-man. Tell me something true.', 'Somebody copied my flow again. Again.'],
      workaholic: ['Six hours in. Hook or bridge first?', 'What did you finish today?'],
      mysterious: ['Do you dream in sounds?', 'It is too quiet tonight.'],
      humble: ['How are you, really?', 'Had nine people at a show tonight. They knew the words.'],
    },
    replies: {
      real: ['Honestly? Tired, but I would not trade it.', 'Trying to get better every day. Some days it even works.'],
      hype: ['Better now that you wrote. What is the biggest name in Bayport up to?', 'You could read a parking ticket and it would chart.'],
      funny: ['I have been arguing with a hi-hat since noon. It is winning.', 'My beats are fine. It is me who needs mastering.'],
      direct: ['Working. Three beats this week. You?', 'Finish it first, judge it later.'],
      chill: ['Same as always. Lights low, volume up.', 'Mm. I know the feeling.'],
    },
  },
  invite: {
    lines: {
      any: ['We keep talking about it. Let us actually make a song. You free this week?', 'I have a verse and no beat. You have beats and no verse. Session?'],
      workaholic: ['I have a gap in my schedule. Session?'],
      mysterious: ['I heard something in my head and it had your drums.'],
      flashy: ['I have decided you may produce for me. When?'],
      joker: ['I wrote a hook on a napkin. We need to record it before I sneeze.'],
    },
  },
  when: { lines: { any: ['So when works?'] } },
  freeBeat: {
    lines: {
      any: ['Money is tight this month. Any chance you let me hold a beat for free?', 'I love your stuff but I am broke until Friday. Could you help me out with one?'],
      flashy: ['Send me a free one. Call it an investment in me.'],
      joker: ['Would you accept payment in compliments? Your beats are gorgeous. See, paid.'],
      hothead: ['Everybody else sends me free beats. Why not you?'],
    },
  },
  copied: {
    lines: {
      any: ['The drums on "{beat}" sound a lot like mine.', 'Heard "{beat}". Heard myself in it too.'],
      hothead: ['Those are MY drums on "{beat}". Explain.'],
      joker: ['Cute beat, "{beat}". I liked it more when I made it.'],
      flashy: ['"{beat}" is a tribute to me, right? Say it is a tribute.'],
    },
    replies: {
      real: ['I listen to you a lot, so maybe it rubbed off. It was never meant as a copy.', 'You influenced me. I will own that. But I made that beat myself.'],
      hype: ['If it sounds like you, that is the best thing anyone said about it.', 'You invented half of what I do. Respect.'],
      funny: ['Two producers used a kick drum. Alert the news.', 'I would steal from someone with better snares.'],
      direct: ['I programmed every hit. I can send you the project file.', 'It is mine. Compare them side by side.'],
      chill: ['Drums are drums.', 'Funny how that happens.'],
    },
  },
  flaked: {
    lines: {
      any: ['Could not make it today, something came up. My bad.', 'Overslept. I am so sorry about the session.'],
      flashy: ['Got a better offer today. You understand.'],
      hothead: ['I was not in the mood. We can do another day.'],
      joker: ['I got on the wrong bus and now I live here. Sorry about the session.'],
      mysterious: ['The day was wrong.'],
    },
  },
};

/** Your answers to the practical questions. */
export const PLAIN = {
  later: 'Not this week. I will write you.',
  freeYes: 'Take "{beat}". Just credit me.',
  freeHalf: 'I can do "{beat}" for {price}.',
  freeNo: 'I cannot give those away. I pay rent with them.',
  flakedOk: 'It happens. Let us pick another day.',
  flakedMad: 'You could have texted. I lost a whole day.',
  flakedLeave: 'Alright. Let us leave it for now.',
} as const;

export const PLAIN_ANSWERS = {
  freeYes: { any: ['You are the best. I will not forget this.', 'Wow, thank you. Writing to it tonight.'], flashy: ['Smart move. Remember this day.'] },
  freeHalf: { any: ['Deal. Sending it now.', 'I can do that. Thank you.'] },
  freeNo: { any: ['Fair enough.', 'I get it. Had to ask.'], hothead: ['Unbelievable. I will remember that.'], flashy: ['Your loss, truly.'] },
  flakedMad: { any: ['You are right. I owe you one.', 'I deserved that. Sorry.'], hothead: ['Do NOT talk to me like that.'], flashy: ['Relax, it is one afternoon.'] },
  flakedLeave: { any: ['Okay. I am around.'] },
  booked: { any: ['{time}, {place}. See you there.', 'Locked in. {time}, {place}.'], mysterious: ['{time}. {place}. Good.'], joker: ['{time}, {place}. Writing it on my hand.'] },
} satisfies Record<string, Lines>;

// ---------- Beef on Chirp ----------

export type BeefReason = 'credit' | 'noShow' | 'copied' | 'claim' | 'session' | 'attention';

/** Your posts when you call someone out. */
export const CALL_OUTS: Record<'credit' | 'attention', Partial<Record<Tone, string[]>>> = {
  credit: {
    direct: ['I made the beat on "{hit}". {other} left my name off. I have the license right here.', '{other} is getting streams off my work and forgot to say whose work it is.'],
    funny: ['Fun fact: "{hit}" by {other} was produced by nobody. The beat just appeared. A miracle.', 'Looking for the producer of "{hit}". Tall, broke, looks exactly like me.'],
    real: ['I love "{hit}". I also made it. Would be nice if {other} said so.'],
  },
  attention: {
    direct: ['{other} is overrated. I said what I said.', 'I would not let {other} rap on my ringtone.'],
    funny: ['{other} records in one take because nobody wants to hear a second one.', 'My smoke detector has better timing than {other}.'],
    hype: ['There are two kinds of people in {genre}: me, and people like {other} who wish they were.'],
  },
};

/** Your answers when it's your turn. */
export type ComebackId = 'clapBack' | 'joke' | 'settle' | 'quiet';
export const COMEBACKS: Record<ComebackId, { label: string; hint: string; lines: string[] }> = {
  clapBack: { label: 'Clap back', hint: 'Win big or lose big', lines: ['{other} has been quiet since my last beat dropped. Now I see why.', 'Say it in the studio, {other}. You know where I am.', '{other} is typing a lot for someone with nothing on the chart.'] },
  joke: { label: 'Make a joke', hint: 'Smaller risk', lines: ['Did {other} get a new phone or a new personality? Neither works.', 'Somebody give {other} a snack and a nap.', 'I read what {other} wrote in the voice of a sad accordion. Better that way.'] },
  settle: { label: 'Settle it in private', hint: 'Ends it if they agree', lines: ['Hey. Not doing this in public. Can we talk?'] },
  quiet: { label: 'Stay quiet', hint: 'Let it blow over', lines: [''] },
};
