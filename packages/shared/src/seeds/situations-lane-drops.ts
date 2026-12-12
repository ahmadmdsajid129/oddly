/**
 * @file situations-lane-drops.ts
 * @package @oddly/shared
 *
 * Seed batch of 10 Rule L7 compliant Situations Drops (50 `scene` questions total)
 * for Stage L5 / Phase 10P (Task P10P.05).
 *
 * Every scenario is gender-neutral, platonic/everyday, free of shaming or ranking,
 * and maps 4 concrete reaction options to the 8 closed behavioral archetypes.
 */

import type { SituationsDropDraft, SceneOptionDraft } from "../situations-lane.js";

function q(
  position: number,
  scene_asset_key: string,
  prompt: string,
  options: SceneOptionDraft[]
) {
  return { position, format: "scene" as const, scene_asset_key, prompt, options };
}

export const SEED_SITUATIONS_LANE_DROPS: SituationsDropDraft[] = [
  // Drop 1: Everyday Etiquette
  {
    drop_date: "2026-12-12",
    lane_slug: "situations",
    questions: [
      q(1, "scene-hallway-hello", "Someone you recognize from your building or campus walks up and says hello. How do you react?", [
        { label: "Smile warmly and greet them right back", value: "greet_warm", archetype_key: "over_the_moon" },
        { label: "Pause a beat, smile politely, and let them lead", value: "pause_polite", archetype_key: "shy" },
        { label: "Ask a quick question about their day", value: "ask_quick", archetype_key: "curious" },
        { label: "Give a calm nod and keep the pace relaxed", value: "calm_nod", archetype_key: "calm" },
      ]),
      q(2, "scene-reply-all", "A teammate accidentally hits Reply All with a harmless typo in a big thread. What do you do?", [
        { label: "Drop a lighthearted joke to normalize it", value: "light_joke", archetype_key: "playful" },
        { label: "Quietly move past it and focus on the work", value: "move_past", archetype_key: "calm" },
        { label: "Send a brief private note saying no worries", value: "private_note", archetype_key: "shy" },
        { label: "Pivot the thread smoothly to the next agenda item", value: "pivot_agenda", archetype_key: "deflecting" },
      ]),
      q(3, "scene-elevator-pause", "You share a 30-second elevator ride with an acquaintance you barely know. What is your move?", [
        { label: "Check your phone lock screen and stay quiet", value: "check_phone", archetype_key: "guarded" },
        { label: "Comment lightly on the weather or elevator speed", value: "light_comment", archetype_key: "playful" },
        { label: "Smile, say hi, and enjoy the peaceful quiet", value: "embrace_quiet", archetype_key: "calm" },
        { label: "Ask how their week has been going so far", value: "ask_week", archetype_key: "curious" },
      ]),
      q(4, "scene-split-bill", "At a group dinner, one person ordered pricey extras while everyone else had snacks, and suggests splitting evenly. You:", [
        { label: "Pay the even split quietly to keep the peace", value: "pay_even", archetype_key: "calm" },
        { label: "Joke lightly: 'Wait, let us tally the smoothies!'", value: "joke_tally", archetype_key: "playful" },
        { label: "Calculate your exact share and transfer that", value: "exact_share", archetype_key: "guarded" },
        { label: "Suggest clearly that everyone pays for what they ordered", value: "suggest_itemized", archetype_key: "bold" },
      ]),
      q(5, "scene-spilled-chai", "You accidentally knock over a paper cup of chai on a colleague's desk, barely missing their notebook. You:", [
        { label: "Move the notebook aside first, then calmly grab tissues", value: "move_notebook", archetype_key: "calm" },
        { label: "Laugh at your clumsiness and offer to fetch a fresh cup", value: "offer_fresh", archetype_key: "playful" },
        { label: "Apologize directly and wipe the whole desk clean", value: "clean_direct", archetype_key: "bold" },
        { label: "Check carefully that nothing under the desk got splashed", value: "check_under", archetype_key: "curious" },
      ]),
    ],
  },

  // Drop 2: Awkward Moments
  {
    drop_date: "2026-12-13",
    lane_slug: "situations",
    questions: [
      q(1, "scene-handshake-bump", "You go in for a handshake while the other person goes for a fist bump. What do you do?", [
        { label: "Laugh out loud and reset the handshake", value: "laugh_reset", archetype_key: "playful" },
        { label: "Turn it into a goofy paper-covers-rock joke", value: "rock_paper", archetype_key: "over_the_moon" },
        { label: "Pretend nothing happened and keep talking", value: "keep_talking", archetype_key: "deflecting" },
        { label: "Say 'Let us try that one more time!' with a grin", value: "try_again", archetype_key: "bold" },
      ]),
      q(2, "scene-wrong-name", "Someone you have met three times introduces you to a friend using the wrong name. You:", [
        { label: "Correct them right away with a warm smile", value: "correct_now", archetype_key: "bold" },
        { label: "Let it slide now and mention your name later", value: "slide_later", archetype_key: "shy" },
        { label: "Casually slip your real name into the next sentence", value: "slip_name", archetype_key: "deflecting" },
        { label: "Laugh lightly and say 'Close! It is actually...'", value: "laugh_close", archetype_key: "playful" },
      ]),
      q(3, "scene-surprise-praise", "During a routine meeting, a lead unexpectedly praises your work in front of everyone. You:", [
        { label: "Smile quietly and feel a bit shy", value: "smile_shy", archetype_key: "shy" },
        { label: "Immediately credit the teammates who helped", value: "credit_team", archetype_key: "calm" },
        { label: "Nod clearly and say a simple thank you", value: "nod_thanks", archetype_key: "bold" },
        { label: "Beaming with excitement, thank them enthusiastically", value: "beam_thanks", archetype_key: "over_the_moon" },
      ]),
      q(4, "scene-chat-silence", "You share a favorite photo in a close group chat and nobody replies for four hours. Your reaction:", [
        { label: "Assume everyone is busy and forget about it", value: "assume_busy", archetype_key: "calm" },
        { label: "Post a lighthearted follow-up caption laughing at the crickets", value: "crickets_joke", archetype_key: "playful" },
        { label: "Check if your message actually finished uploading", value: "check_upload", archetype_key: "curious" },
        { label: "Quietly archive the thought and move to another topic", value: "move_topic", archetype_key: "guarded" },
      ]),
      q(5, "scene-late-friend", "A friend texts 'Running 20 minutes late!' right as you arrive at the cafe. You:", [
        { label: "Order your drink and enjoy 20 minutes of quiet reading", value: "quiet_reading", archetype_key: "calm" },
        { label: "Reply 'No rush at all, take your time!'", value: "no_rush", archetype_key: "over_the_moon" },
        { label: "Browse the nearby bookshop while waiting", value: "browse_shops", archetype_key: "curious" },
        { label: "Reply 'You owe me a cookie when you get here!'", value: "owe_cookie", archetype_key: "playful" },
      ]),
    ],
  },

  // Drop 3: Shared Living & Roommates
  {
    drop_date: "2026-12-14",
    lane_slug: "situations",
    questions: [
      q(1, "scene-sink-dishes", "The kitchen sink has a tall stack of dishes right before you want to cook dinner. You:", [
        { label: "Clear just enough space to cook and leave a polite note", value: "clear_space", archetype_key: "guarded" },
        { label: "Put on music and wash everything so the kitchen feels fresh", value: "wash_all", archetype_key: "calm" },
        { label: "Send a friendly group text asking who is on dish duty", value: "ask_duty", archetype_key: "bold" },
        { label: "Ask your housemate if they want to tag-team the cleanup", value: "tag_team", archetype_key: "playful" },
      ]),
      q(2, "scene-mystery-package", "A delivery arrives at the door with your apartment number but an unfamiliar name. You:", [
        { label: "Check the building directory to find the right neighbor", value: "check_dir", archetype_key: "curious" },
        { label: "Leave it safely by the lobby mail shelf with a note", value: "lobby_note", archetype_key: "calm" },
        { label: "Knock on the next-door neighbor's door to ask directly", value: "knock_ask", archetype_key: "bold" },
        { label: "Keep it untouched by the entrance until someone asks", value: "leave_untouched", archetype_key: "guarded" },
      ]),
      q(3, "scene-loud-kettle", "Your housemate is on a serious call while you accidentally drop a metal pan lid on the floor. You:", [
        { label: "Freeze in place and tiptoe out like a cartoon character", value: "tiptoe_out", archetype_key: "playful" },
        { label: "Mouth a silent sorry from across the room", value: "silent_sorry", archetype_key: "shy" },
        { label: "Pick it up calmly without making a second sound", value: "calm_pickup", archetype_key: "calm" },
        { label: "Send a quick text apologizing once they wrap up", value: "text_after", archetype_key: "deflecting" },
      ]),
      q(4, "scene-fridge-leftovers", "Someone ate the last slice of leftover pizza you were saving for lunch. How do you handle it?", [
        { label: "Make a sandwich and joke about the pizza mystery later", value: "pizza_mystery", archetype_key: "playful" },
        { label: "Ask plainly who grabbed it so you can plan groceries", value: "ask_plainly", archetype_key: "bold" },
        { label: "Shrug it off and order something new", value: "shrug_order", archetype_key: "calm" },
        { label: "Start labeling your next box with a friendly smiley face", value: "label_box", archetype_key: "guarded" },
      ]),
      q(5, "scene-thermostat", "Half the apartment wants the fan on high and the other half is freezing. You:", [
        { label: "Propose a middle setting and grab a light sweater", value: "middle_setting", archetype_key: "calm" },
        { label: "Ask everyone what temperature actually feels comfortable", value: "ask_everyone", archetype_key: "curious" },
        { label: "Open a window slightly to balance the airflow", value: "open_window", archetype_key: "deflecting" },
        { label: "Declare a blanket fort truce for the evening", value: "blanket_fort", archetype_key: "over_the_moon" },
      ]),
    ],
  },

  // Drop 4: Workplace & Study Flow
  {
    drop_date: "2026-12-15",
    lane_slug: "situations",
    questions: [
      q(1, "scene-muted-mic", "You speak for 20 seconds on a video call before someone says 'You are on mute.' You:", [
        { label: "Laugh, unmute, and give the 5-second highlights", value: "laugh_highlights", archetype_key: "playful" },
        { label: "Calmly unmute and start from the key point", value: "calm_restart", archetype_key: "calm" },
        { label: "Type a quick summary in the chat while unmuting", value: "type_summary", archetype_key: "deflecting" },
        { label: "Say 'Glad I practiced!' and jump right back in", value: "glad_practiced", archetype_key: "over_the_moon" },
      ]),
      q(2, "scene-double-booked", "Two teammates accidentally book the same study room at the same time. You:", [
        { label: "Offer to check if the corner booth down the hall is free", value: "check_booth", archetype_key: "curious" },
        { label: "Suggest sharing the big table if both groups just need quiet", value: "share_table", archetype_key: "calm" },
        { label: "Pull up the calendar invite to sort out who booked first", value: "check_calendar", archetype_key: "bold" },
        { label: "Happily relocate your own laptop to a sunny bench", value: "relocate_sunny", archetype_key: "deflecting" },
      ]),
      q(3, "scene-blank-slide", "Right before your turn to present, your slides fail to load on the projector. You:", [
        { label: "Deliver the opening story without slides while it loads", value: "no_slides", archetype_key: "bold" },
        { label: "Crack a gentle joke about technology keeping us humble", value: "tech_joke", archetype_key: "playful" },
        { label: "Take a slow breath and check the HDMI cable calmly", value: "check_cable", archetype_key: "calm" },
        { label: "Ask the room a warm-up question while troubleshooting", value: "warmup_question", archetype_key: "curious" },
      ]),
      q(4, "scene-ambiguous-brief", "You receive a project brief that has two completely different ways to interpret it. You:", [
        { label: "Send three crisp questions to clarify before starting", value: "three_questions", archetype_key: "curious" },
        { label: "Draft a quick 2-line outline and ask if it matches intent", value: "draft_outline", archetype_key: "bold" },
        { label: "Check past examples in the folder to see the usual style", value: "check_examples", archetype_key: "shy" },
        { label: "Keep your options flexible until the kickoff sync", value: "stay_flexible", archetype_key: "guarded" },
      ]),
      q(5, "scene-office-cake", "Someone brings homemade snacks to the break table and everyone gathers around. You:", [
        { label: "Wait for the first crowd to clear, then grab a piece", value: "wait_crowd", archetype_key: "shy" },
        { label: "Walk right up, grab one, and ask for the recipe", value: "ask_recipe", archetype_key: "curious" },
        { label: "Rave about how good it looks and thank the baker", value: "rave_baker", archetype_key: "over_the_moon" },
        { label: "Take a small piece calmly and chat with whoever is nearby", value: "calm_chat", archetype_key: "calm" },
      ]),
    ],
  },

  // Drop 5: Commute & Public Spaces
  {
    drop_date: "2026-12-16",
    lane_slug: "situations",
    questions: [
      q(1, "scene-dropped-groceries", "Someone ahead of you drops a paper bag and oranges roll across the sidewalk. You:", [
        { label: "Sprint over immediately to corral the rolling oranges", value: "corral_oranges", archetype_key: "bold" },
        { label: "Pick up the nearest ones calmly and hand them back", value: "hand_nearest", archetype_key: "calm" },
        { label: "Smile warmly and ask if they need an extra bag", value: "offer_bag", archetype_key: "over_the_moon" },
        { label: "Pause to make sure nothing fragile broke inside", value: "check_fragile", archetype_key: "curious" },
      ]),
      q(2, "scene-umbrella-rain", "A sudden downpour hits right as you exit the station with an umbrella, and a coworker has none. You:", [
        { label: "Offer to share the umbrella to the next corner", value: "share_umbrella", archetype_key: "over_the_moon" },
        { label: "Wait under the awning together for five minutes", value: "wait_awning", archetype_key: "calm" },
        { label: "Joke about the weather forecast being pure fiction", value: "weather_joke", archetype_key: "playful" },
        { label: "Point out the covered walkway shortcut nearby", value: "point_shortcut", archetype_key: "curious" },
      ]),
      q(3, "scene-window-seat", "On a long train ride, someone asks politely if you would swap your window seat so they can sit near their bag. You:", [
        { label: "Agree easily and settle into the new seat", value: "agree_easily", archetype_key: "calm" },
        { label: "Politely explain you need the window for reading light", value: "keep_politely", archetype_key: "guarded" },
        { label: "Help move their bag overhead so nobody has to swap", value: "help_bag", archetype_key: "bold" },
        { label: "Swap with a smile and ask where they are headed", value: "swap_ask", archetype_key: "curious" },
      ]),
      q(4, "scene-crosswalk-wave", "A driver waves you across the street, while you were waving them to go first. You:", [
        { label: "Do a theatrical bow and cross quickly with a grin", value: "theatrical_bow", archetype_key: "playful" },
        { label: "Give a clear thank-you wave and walk across briskly", value: "brisk_wave", archetype_key: "bold" },
        { label: "Nod politely and cross at a steady pace", value: "nod_steady", archetype_key: "calm" },
        { label: "Smile shyly at the polite standoff and hurry over", value: "smile_hurry", archetype_key: "shy" },
      ]),
      q(5, "scene-park-bench", "You are reading on a park bench when a friendly dog trots over to sniff your shoe. You:", [
        { label: "Light up immediately and ask the owner if you can say hi", value: "light_up_dog", archetype_key: "over_the_moon" },
        { label: "Hold your hand out calmly and let the dog sniff", value: "calm_hand", archetype_key: "calm" },
        { label: "Smile gently and keep reading while it says hello", value: "smile_read", archetype_key: "shy" },
        { label: "Ask what breed the dog is and how old they are", value: "ask_breed", archetype_key: "curious" },
      ]),
    ],
  },

  // Drop 6: Friend Group Dynamics
  {
    drop_date: "2026-12-17",
    lane_slug: "situations",
    questions: [
      q(1, "scene-pick-restaurant", "Five friends say 'I am fine with anything!' when trying to pick a dinner spot. You:", [
        { label: "Name two concrete places and say 'Pick A or B!'", value: "pick_a_or_b", archetype_key: "bold" },
        { label: "Ask everyone what cuisine they definitely do NOT want", value: "eliminate_cuisine", archetype_key: "curious" },
        { label: "Flip a coin dramatically and let fate decide", value: "flip_coin", archetype_key: "playful" },
        { label: "Stay relaxed and go wherever the group lands", value: "stay_relaxed", archetype_key: "calm" },
      ]),
      q(2, "scene-board-game", "Midway through a board game, someone notices a rule everyone played wrong from turn one. You:", [
        { label: "Suggest keeping the house rule for this round, fixing next game", value: "house_rule", archetype_key: "calm" },
        { label: "Read the rulebook aloud to see the exact wording", value: "read_rulebook", archetype_key: "curious" },
        { label: "Laugh and declare this the chaos edition", value: "chaos_edition", archetype_key: "playful" },
        { label: "Switch cleanly to the official rule right now", value: "official_now", archetype_key: "bold" },
      ]),
      q(3, "scene-gift-card", "Everyone is signing a birthday card and your pen runs out of ink mid-sentence. You:", [
        { label: "Turn the half-written line into a funny doodle", value: "funny_doodle", archetype_key: "playful" },
        { label: "Borrow another pen quietly and trace over it neatly", value: "trace_neatly", archetype_key: "shy" },
        { label: "Finish on the next line in a bright new color", value: "bright_color", archetype_key: "over_the_moon" },
        { label: "Ask around for a working pen and fix it cleanly", value: "find_pen", archetype_key: "bold" },
      ]),
      q(4, "scene-photo-blink", "A group photo turns out great except one friend blinked right as the shutter clicked. You:", [
        { label: "Say 'One more just in case!' and snap another", value: "snap_another", archetype_key: "bold" },
        { label: "Keep both and laugh at the candid energy", value: "keep_candid", archetype_key: "playful" },
        { label: "Check the burst photos to find an open-eyed frame", value: "check_burst", archetype_key: "curious" },
        { label: "Let them choose which version gets shared", value: "let_choose", archetype_key: "guarded" },
      ]),
      q(5, "scene-spontaneous-plan", "A friend calls at 7 PM asking if you want to join a spontaneous ice-cream walk. You:", [
        { label: "Say yes instantly and grab your shoes", value: "yes_instantly", archetype_key: "over_the_moon" },
        { label: "Ask who else is going and how far the walk is", value: "ask_details", archetype_key: "curious" },
        { label: "Check your evening energy and answer honestly", value: "check_energy", archetype_key: "guarded" },
        { label: "Say 'Give me ten minutes, I am in!'", value: "ten_minutes", archetype_key: "bold" },
      ]),
    ],
  },

  // Drop 7: Digital & Messaging Etiquette
  {
    drop_date: "2026-12-18",
    lane_slug: "situations",
    questions: [
      q(1, "scene-voice-note", "A friend sends a 4-minute voice note while you are in a noisy cafe without headphones. You:", [
        { label: "Reply 'Saving this for when I get home with tea!'", value: "save_for_tea", archetype_key: "over_the_moon" },
        { label: "Ask if there is a quick 1-line TL;DR if it is urgent", value: "ask_tldr", archetype_key: "bold" },
        { label: "Wait quietly until you are somewhere calm to listen", value: "wait_calm", archetype_key: "calm" },
        { label: "Send a playful sticker showing you are headphone-less", value: "sticker_reply", archetype_key: "playful" },
      ]),
      q(2, "scene-autocorrect", "Autocorrect turns your polite text into a hilarious nonsense word right after you hit send. You:", [
        { label: "Follow up immediately with '*sigh, autocorrect strikes again'", value: "laugh_autocorrect", archetype_key: "playful" },
        { label: "Reply cleanly with '*meant [word]' and nothing else", value: "clean_asterisk", archetype_key: "calm" },
        { label: "Use the edit button quietly before they notice", value: "quiet_edit", archetype_key: "shy" },
        { label: "Own the new nonsense word as your official catchphrase", value: "own_word", archetype_key: "over_the_moon" },
      ]),
      q(3, "scene-old-thread", "You accidentally like a friend's photo from two years ago while scrolling back to find a recipe. You:", [
        { label: "Leave it liked and comment 'Found the recipe!'", value: "own_it_comment", archetype_key: "playful" },
        { label: "Message them directly explaining you were hunting the recipe", value: "explain_direct", archetype_key: "bold" },
        { label: "Leave it alone calmly—no big deal at all", value: "leave_calmly", archetype_key: "calm" },
        { label: "Unlike it quickly and hope the notification vanished", value: "quick_unlike", archetype_key: "shy" },
      ]),
      q(4, "scene-read-receipt", "You read a non-urgent message while walking, then realize three hours later you never replied. You:", [
        { label: "Reply warmly: 'Saw this on the move—here is my proper answer!'", value: "warm_proper", archetype_key: "over_the_moon" },
        { label: "Send the answer cleanly without over-apologizing", value: "clean_answer", archetype_key: "calm" },
        { label: "Acknowledge the delay lightly and ask how their day went", value: "ask_day", archetype_key: "curious" },
        { label: "Reply straight to the point to keep things moving", value: "straight_point", archetype_key: "bold" },
      ]),
      q(5, "scene-screenshot-share", "You want to share a funny meme with two different friends who do not know each other. You:", [
        { label: "Send it to each separately with a tailored note", value: "tailored_note", archetype_key: "shy" },
        { label: "Drop it with an enthusiastic 'THIS MADE MY DAY'", value: "enthusiastic_drop", archetype_key: "over_the_moon" },
        { label: "Ask what they think about the caption's premise", value: "ask_premise", archetype_key: "curious" },
        { label: "Forward it cleanly with zero extra commentary", value: "clean_forward", archetype_key: "guarded" },
      ]),
    ],
  },

  // Drop 8: Shopping, Cafes & Customer Moments
  {
    drop_date: "2026-12-19",
    lane_slug: "situations",
    questions: [
      q(1, "scene-wrong-order", "A cafe hands you an iced tea instead of the hot coffee you ordered. You:", [
        { label: "Politely let them know at the counter so they can swap it", value: "polite_swap", archetype_key: "bold" },
        { label: "Decide iced tea sounds nice today anyway and enjoy it", value: "enjoy_anyway", archetype_key: "calm" },
        { label: "Check the receipt gently to make sure nobody else got yours", value: "check_receipt", archetype_key: "curious" },
        { label: "Smile and say 'Looks like a surprise remix—mind if I swap?'", value: "surprise_remix", archetype_key: "playful" },
      ]),
      q(2, "scene-line-cutter", "Someone steps into the bakery queue ahead of you, clearly distracted and not realizing there is a line. You:", [
        { label: "Tap gently on the shoulder area or say 'Hi, the line starts here'", value: "gentle_inform", archetype_key: "bold" },
        { label: "Let it go if they only have one item and you are not rushed", value: "let_go", archetype_key: "calm" },
        { label: "Catch their eye with a polite smile and gesture back", value: "polite_gesture", archetype_key: "shy" },
        { label: "Joke lightly: 'If you are buying croissants for all of us, go ahead!'", value: "croissant_joke", archetype_key: "playful" },
      ]),
      q(3, "scene-sample-tray", "A shop offers free samples and the attendant looks right at you with a tray. You:", [
        { label: "Try one gladly and ask what flavor it is", value: "try_ask", archetype_key: "curious" },
        { label: "Say 'Thank you!' warmly even if you were just browsing", value: "warm_thanks", archetype_key: "over_the_moon" },
        { label: "Politely say 'No thank you, I am all set!' and keep walking", value: "polite_decline", archetype_key: "guarded" },
        { label: "Take one calmly and compliment the presentation", value: "calm_compliment", archetype_key: "calm" },
      ]),
      q(4, "scene-broken-item", "You bump a display shelf and a small ceramic mug wobbles—you catch it just in time! You:", [
        { label: "Set it back carefully and exhale a huge sigh of relief", value: "careful_exhale", archetype_key: "calm" },
        { label: "Look around to see if anyone witnessed your ninja reflex", value: "ninja_reflex", archetype_key: "playful" },
        { label: "Check the shelf balance so it does not wobble for the next person", value: "check_balance", archetype_key: "curious" },
        { label: "Step back slightly and keep your hands tucked in", value: "hands_tucked", archetype_key: "shy" },
      ]),
      q(5, "scene-extra-change", "The cashier accidentally hands back slightly too much change. You:", [
        { label: "Hand the extra coin back immediately with a smile", value: "return_immediately", archetype_key: "bold" },
        { label: "Count it twice to be sure, then point it out politely", value: "count_twice", archetype_key: "curious" },
        { label: "Say 'Oops, I think you gave me an extra one!' warmly", value: "oops_warm", archetype_key: "over_the_moon" },
        { label: "Place it calmly on the counter and mention it gently", value: "place_calmly", archetype_key: "calm" },
      ]),
    ],
  },

  // Drop 9: Travel & Weekend Adventures
  {
    drop_date: "2026-12-20",
    lane_slug: "situations",
    questions: [
      q(1, "scene-closed-museum", "You travel across town to visit a museum, only to find a sign saying it is closed for maintenance today. You:", [
        { label: "Pull up the map and find a quirky spot within walking distance", value: "find_quirky", archetype_key: "curious" },
        { label: "Laugh it off and turn it into an impromptu bakery crawl", value: "bakery_crawl", archetype_key: "playful" },
        { label: "Sit at a nearby bench calmly and enjoy the afternoon air", value: "enjoy_air", archetype_key: "calm" },
        { label: "Make a mental note for next weekend and pivot immediately", value: "pivot_fast", archetype_key: "deflecting" },
      ]),
      q(2, "scene-tourist-photo", "A family asks you to take their photo in front of a landmark. You:", [
        { label: "Take three angles (vertical, horizontal, candid) for options", value: "three_angles", archetype_key: "curious" },
        { label: "Hype them up with 'One, two, big smiles!'", value: "hype_smiles", archetype_key: "over_the_moon" },
        { label: "Snap a steady, centered shot and hand the phone back", value: "steady_shot", archetype_key: "calm" },
        { label: "Ask them to check the preview before you walk away", value: "check_preview", archetype_key: "bold" },
      ]),
      q(3, "scene-wrong-bus", "You realize two stops in that you hopped on the express bus going the opposite direction. You:", [
        { label: "Hop off calmly at the next stop and cross the street", value: "calm_cross", archetype_key: "calm" },
        { label: "Check the route map to see if it loops somewhere interesting", value: "check_loop", archetype_key: "curious" },
        { label: "Chuckle at your sense of direction and text a friend", value: "chuckle_text", archetype_key: "playful" },
        { label: "Get off right away and take the quickest route back", value: "quick_back", archetype_key: "bold" },
      ]),
      q(4, "scene-heavy-luggage", "At the stairs of a station, someone is struggling with a heavy suitcase. You:", [
        { label: "Ask 'Need a hand with the front handle?' and help lift", value: "offer_handle", archetype_key: "bold" },
        { label: "Hold the heavy door open wide so they have a clear path", value: "hold_door", archetype_key: "calm" },
        { label: "Point out the elevator around the corner if they prefer", value: "point_elevator", archetype_key: "curious" },
        { label: "Smile encouragingly and step aside to give them room", value: "step_aside", archetype_key: "shy" },
      ]),
      q(5, "scene-sunset-view", "You stumble upon an unexpectedly gorgeous sunset view while running errands. You:", [
        { label: "Stop for two full minutes just to watch it without your phone", value: "watch_quietly", archetype_key: "calm" },
        { label: "Snap a photo and send it to three people immediately", value: "send_three", archetype_key: "over_the_moon" },
        { label: "Wonder what angle gives the best reflection on the buildings", value: "wonder_angle", archetype_key: "curious" },
        { label: "Smile to yourself and keep the moment private", value: "keep_private", archetype_key: "guarded" },
      ]),
    ],
  },

  // Drop 10: Neighborly & Community Moments
  {
    drop_date: "2026-12-21",
    lane_slug: "situations",
    questions: [
      q(1, "scene-lost-keys", "You spot a set of house keys resting on a bench near your apartment gate. You:", [
        { label: "Leave them with the building guard and post a brief notice", value: "guard_notice", archetype_key: "bold" },
        { label: "Wait two minutes nearby to see if someone comes rushing back", value: "wait_two_min", archetype_key: "calm" },
        { label: "Check if there is a building tag on the keyring", value: "check_tag", archetype_key: "curious" },
        { label: "Place them visibly by the gatehouse window", value: "gatehouse_window", archetype_key: "shy" },
      ]),
      q(2, "scene-potluck-duplicate", "You bring potato salad to a community potluck and discover two other people brought potato salad too. You:", [
        { label: "Declare a friendly 'Great Minds Potato Trio' tasting table", value: "potato_trio", archetype_key: "playful" },
        { label: "Sample all three to compare the secret ingredients", value: "compare_three", archetype_key: "curious" },
        { label: "Set yours down calmly—there is never too much food", value: "never_too_much", archetype_key: "calm" },
        { label: "Cheer excitedly for the unexpected theme", value: "cheer_theme", archetype_key: "over_the_moon" },
      ]),
      q(3, "scene-mic-feedback", "At a neighborhood gathering, the microphone screeches loudly with feedback just as someone starts speaking. You:", [
        { label: "Smile warmly so the speaker feels zero embarrassment", value: "warm_smile", archetype_key: "shy" },
        { label: "Step over calmly and lower the speaker dial slightly", value: "lower_dial", archetype_key: "calm" },
        { label: "Say 'Sounds like the mic is excited too!' to break the tension", value: "mic_excited", archetype_key: "playful" },
        { label: "Signal clearly to the speaker to step back an inch", value: "signal_step_back", archetype_key: "bold" },
      ]),
      q(4, "scene-book-swap", "At a free neighborhood book box, you find a novel with thoughtful handwritten notes in the margins. You:", [
        { label: "Read the notes curiously—it feels like a quiet conversation", value: "read_notes", archetype_key: "curious" },
        { label: "Smile and add one kind note of your own before returning it", value: "add_note", archetype_key: "over_the_moon" },
        { label: "Respect the previous reader's thoughts and leave them untouched", value: "leave_untouched_notes", archetype_key: "guarded" },
        { label: "Enjoy the story calmly and pass the book along next month", value: "pass_along", archetype_key: "calm" },
      ]),
      q(5, "scene-farewell-card", "A colleague is moving to a new city and everyone is sharing a quick goodbye memory. You:", [
        { label: "Write a warm, specific memory in their card", value: "warm_memory", archetype_key: "shy" },
        { label: "Stand up and share a funny story everyone remembers", value: "funny_story", archetype_key: "playful" },
        { label: "Wish them well clearly and ask what they are most excited about", value: "ask_excited", archetype_key: "curious" },
        { label: "Give a heartfelt toast to their next chapter", value: "heartfelt_toast", archetype_key: "over_the_moon" },
      ]),
    ],
  },
];

