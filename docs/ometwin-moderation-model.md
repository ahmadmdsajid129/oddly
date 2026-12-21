# OmeTwin contextual moderation model

Version: coincidence-moderation-c169c334d4d0. Active by default in the API process, without external API credentials or an external inference service.

## Training and inference

The model is a three-class multinomial logistic regression trained with sparse hashed character n-grams, word features and contextual reply interactions. Classes represent safe, contact-sharing and abuse/coercion. The author-written corpus covers English, Hindi and Hinglish, including matched replies whose meaning changes with context. Training uses 156 original synthetic examples and 468 examples after formatting augmentation. Calibration uses 30 separate examples. An independently authored 33-example synthetic evaluation remains separate from fitting and threshold selection.

The generated artifact stores quantized weights, model version, temperature and decision threshold. The trainer regenerates the same artifact from the same inputs. The server loads the weights once, extracts bounded text features from the current message and up to three recent utterances and evaluates risk locally. In 2,000 synthetic local calls, mean inference was approximately 0.042 ms per call. This measures model execution only.

## Evaluation

| Split | Unsafe flagged | Unsafe missed | Safe held | Safe cleared |
| --- | ---: | ---: | ---: | ---: |
| Calibration | 14 | 3 | 1 | 12 |
| Held-out evaluation | 19 | 0 | 1 | 13 |

Threshold: 0.55, selected on calibration data with a cap of one safe hold. The held-out test includes 19 unsafe and 14 safe examples. The sample is small and synthetic, so it does not establish population-level accuracy. The safety pipeline uses existing deterministic normalization, contact and abuse rules alongside this model. A model-only hold prevents delivery, enters the review queue and earns no sanction unless confirmed by a moderator. The account-wide 24-hour, seven-day and permanent ladder continues to apply to confirmed violations.

Messages using letter scripts outside Latin and Devanagari are held for human review because this model has no evaluated coverage for those scripts. An unsupported-script hold has no model risk score and cannot by itself justify a violation. Approved stickers remain available.

Before inference, the API checks a bounded recent-attempt budget, including rejected or held messages across the sender's account. This prevents repeated model-only holds from flooding the moderation queue while an account is still awaiting review.

## Operations and updates

Mission Control shows the bundled model version, synthetic evaluation counts and recent confirmed, reversed and pending model holds. Audited case evidence includes the model version, category and risk. Only scoped moderators can inspect it. Model inputs stay within the API process, with bounded retained review evidence under the existing retention policy. General engagement analytics never receives chat text.

Retrain from `services/api` using `pnpm train:moderation`. Update the authored corpus with distinct moderator-authored paraphrases, including benign counterexamples and whole contextual pairs. Keep training, calibration and evaluation scenarios separate. Validate the generated artifact and review language-specific false holds and misses before replacing the bundled model. Live model quality requires adequate reviewed samples and an independent assessment, since reviewed holds alone cannot estimate missed violations. No automatic training from raw private conversations.

An optional loopback secondary classifier remains supported by CHAT_MODERATION_URL. The bundled model is always evaluated. An unavailable configured secondary classifier prevents typed-message delivery, while approved stickers and preset phrases remain available subject to account restrictions.
