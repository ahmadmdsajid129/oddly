import { promptFingerprint } from "./coincidence-library.js";
import { searchConcepts } from "./coincidence-similarity.js";

// Founder-approved starter bank. Insert as drafts before the explicit approval migration.
const content = `
# Social energy
Your social battery runs out mid-plan.|Head home|Stay for the plot
Someone invites you out ten minutes before leaving.|Get ready|Ask for notice
A friend brings a friend you have never met.|Start the conversation|Let them start
You arrive first at a meetup.|Order something|Wait outside
The group chat has been quiet all week.|Send a random thought|Enjoy the silence
Your friend sends thirty reels.|Watch every one|React to a few
A friend says everyone is going.|Join the crowd|Check if I feel like it
Someone compliments your outfit.|Compliment them back|Say thanks and smile
You have one free evening.|Catch up with friends|Recharge alone
A conversation hits an awkward pause.|Ask a question|Let it breathe
You get invited to a huge gathering.|Go for an hour|Choose a smaller plan
Your friend wants a last-minute road trip.|Pack immediately|Discuss the route
Someone sends a long voice note.|Listen right away|Save for later
You meet a person with the exact same hobby.|Dive into details|Ask about other interests
Friends cannot decide where to sit.|Pick a place|Follow the group
A new person joins your table.|Make room and introduce|Smile and let them settle
You receive a surprise invitation.|Answer instantly|Check my calendar
Your friend changes the plan twice.|Go with it|Suggest a new day
Which small gesture feels warmer?|Remembered preference|Unexpected check-in
The hangout ends but nobody moves.|Keep talking|Say goodbye first
# Digital habits
Your phone is down to its last bit of battery.|Find a charger|Enjoy the break
Your playlist is accidentally played aloud.|Own the vibe|Skip the track
You have forty unread messages.|Clear them|Wait for a quiet moment
Someone sends a meme you saw yesterday.|Laugh again|Send a different one
A video has an oddly long intro.|Wait it out|Skip ahead
Your camera roll is overflowing.|Organize albums|Let the memories pile up
You find an old photo of your room.|Share the nostalgia|Keep it private
You get a notification while watching a film.|Check now|Wait until the end
You cannot decide what to watch.|Browse until inspired|Replay a favorite
What kind of wallpaper feels right?|Minimal pattern|Personal photo
A funny typo slips into a message.|Correct it|Leave it for the joke
Your device offers a weekly screen-time report.|Open it|Ignore it
You discover a great new creator.|Browse their archive|Save one favorite
The Wi-Fi goes out for an hour.|Read or draw|Play something offline
Which message style comes naturally?|Short bursts|One thoughtful paragraph
You open an app and forget why.|Close it|Explore for a minute
You accidentally shuffle a carefully ordered list.|Reorder it|Embrace the surprise
Before a video call you check.|Lighting|Background
An app offers a new interface.|Explore all changes|Stick to familiar controls
You can save one digital souvenir.|A screenshot|A playlist
# Everyday choices
It is raining and you forgot an umbrella.|Wait under cover|Continue carefully
You wake five minutes before your alarm.|Get up|Enjoy the five minutes
The kettle has just boiled.|Make tea|Make something else
You find a seat beside a window.|Take it|Choose the aisle
Your shoes get a little wet.|Change them|Let them dry
You have a blank notebook.|Write neatly|Start anywhere
You notice a stray sticker on your desk.|Put it on something|Save it
You need to tidy one corner.|Clear the desk|Make the bed
You have twenty minutes before leaving.|Do a small task|Take a breather
The lift is taking forever.|Use the stairs|Keep waiting
Your shopping bag has extra space.|Buy a treat|Leave it empty
You have a spare coupon.|Use it today|Save it for later
You spot a beautiful cloud.|Take a picture|Just watch it
You wake to unusual quiet.|Enjoy the peace|Play soft music
An old pen still works perfectly.|Keep using it|Try a new one
You find a lost sock.|Celebrate the pair|Move on
You buy a new water bottle.|Choose a bright color|Choose a neutral color
Your morning starts later than planned.|Rework the day|Continue as usual
You can choose the lighting.|Warm lamp|Natural light
You hear the doorbell unexpectedly.|Check quickly|Wait a moment
# Food and drinks
The cafe has one new item on the menu.|Try it|Order my usual
Your pizza arrives with an extra topping.|Keep it|Pick it off
You can choose one comfort snack.|Something crunchy|Something soft
The sandwich shop offers toasted or fresh.|Toasted|Fresh
There is one biscuit left.|Split it|Offer it to the other person
You have leftover rice.|Make a new dish|Reheat it
The dessert menu arrives.|Choose fruit-based|Choose chocolate-based
You are making breakfast for yourself.|Sweet breakfast|Savory breakfast
You have a free drink voucher.|Try a new flavor|Choose my favorite
Would you order a mystery dish?|Absolutely|Read the ingredients first
The fries come with two dips.|Try both|Pick one favorite
You get a beautifully decorated cupcake.|Take a picture|Eat it happily
You can add one extra flavor.|Tangy|Spicy
Which smells better?|Fresh bread|Fresh coffee
A friend wants to share two dishes.|Order together|Each pick one
You choose a weekend breakfast.|Pancakes|Poha
Your ice cream is melting fast.|Eat quickly|Use a cup
You make a snack for a film.|Popcorn|Chips
The weather gets colder.|Hot chocolate|Ginger tea
You have a choice of cake slices.|Corner with extra icing|Middle slice
# Music and sound
A song has an amazing opening.|Love it immediately|Wait for the chorus
You hear an old song in a shop.|Sing along softly|Enjoy the memory
You make a road-trip playlist.|Upbeat tracks|A relaxed mix
Which instrument would you try for fun?|Drums|Keyboard
You find a live acoustic version.|Play it|Prefer the original
A song gets stuck in your head.|Play it again|Listen to something else
You can choose the room soundtrack.|Instrumental|Lyrics
Someone asks for a song suggestion.|Share a favorite|Find something for their mood
You hear an unfamiliar language in a song.|Enjoy the sound|Look up the meaning
You have a moment of silence.|Keep it quiet|Hum a tune
At a small concert you prefer.|Near the stage|Comfortable spot at the back
You discover an album with a great cover.|Listen from the start|Pick an interesting track
The chorus appears in a different style.|Enjoy the remix|Prefer the original
A friend recognizes your favorite song.|Celebrate it|Ask for theirs
You are studying with background sound.|Lo-fi beats|Rain sounds
Which is more satisfying?|A crisp drumbeat|A smooth bassline
You make a song queue for a group.|Ask for suggestions|Surprise everyone
You hear birds in the early hours.|Listen quietly|Open a window
Which audio souvenir would you save?|Rain on the roof|Waves at the beach
Your favorite track ends.|Replay it|Let the next song start
# Movies and stories
A film has a confusing ending.|Discuss theories|Enjoy the mystery
You can pick a movie genre tonight.|Comedy|Adventure
You start a new series.|One episode|Binge a few
The soundtrack in a film is wonderful.|Save the music|Rewatch the scene
A story jumps forward ten years.|Enjoy the surprise|Want the missing details
Which ending feels more satisfying?|A clear conclusion|Room for imagination
You recognize a familiar background actor.|Point it out|Keep it to myself
A sequel is announced.|Watch the trailer|Wait for the release
You are choosing a film for a group.|Take a vote|Offer two choices
Your favorite film gets a different adaptation.|Try the new take|Return to the original
You discover an unfinished novel.|Read what exists|Choose a complete story
Which fictional setting interests you?|Floating city|Forest village
A character makes an unexpected choice.|Explore their reasons|Focus on what happens next
You sit in a cinema.|Middle row|Near the back
You have a short spare break.|Watch a scene|Read a few pages
Which story device do you prefer?|Hidden clue|Unexpected reversal
The credits include a surprise scene.|Stay seated|Look up the recap later
A novel is narrated by two characters.|Enjoy both views|Prefer one narrator
You can reread a book.|Favorite chapters|Start from page one
The film has a memorable prop.|Sketch it|Imagine owning it
# Games and puzzles
You start a new puzzle with no instructions.|Experiment|Read the hints
You can replay a game level.|Beat my record|Try a different route
A teammate discovers the solution first.|Celebrate|Ask how they found it
Which game reward feels better?|A new ability|A cosmetic sticker
You solve a challenge in a surprising way.|Share the trick|Keep exploring
You can choose a puzzle format.|Shape matching|Sequence logic
A level has two entry routes.|Take the left|Take the right
Your score ties with a friend.|Play a rematch|Celebrate the match
You unlock a bonus level.|Play immediately|Save it for later
Which controller style feels natural?|Precise taps|Smooth dragging
You are given a mystery object in a game.|Inspect it|Test what it does
You must choose one power.|Pause time|Move objects
Which board game strategy appeals?|Careful planning|Quick adaptation
The game offers a practice round.|Try it|Start the real round
You narrowly miss a target.|Retry|Move to another level
You find a hidden passage.|Explore|Finish the main mission
Which cooperative role is more fun?|Navigator|Builder
You have a limited number of moves.|Plan all moves|Adjust as I go
A puzzle changes its rules halfway.|Adapt|Start over to understand
You can design a game world.|Tiny paper town|Floating islands
# Creativity
You have a blank canvas.|Draw a shape|Pick a color first
You make a birthday card.|Hand-draw it|Create a collage
You can customize a little sticker.|Funny face|Abstract symbol
You find a beautiful piece of packaging.|Reuse it for art|Recycle it
Which texture do you like?|Rough paper|Smooth fabric
You start a photo project.|Everyday objects|Interesting shadows
Your drawing does not match the plan.|Turn it into something|Start again
You select a color palette.|Two bold colors|Soft mixed colors
You have a free hour to make something.|Fold paper|Paint a small object
You design a fictional shop sign.|Playful handwriting|Simple lettering
You make a bookmark.|Illustrate it|Write a tiny message
Which creative challenge sounds fun?|Draw with one line|Draw from memory
You have an empty shelf.|Arrange collected things|Leave space
You make an album cover.|Illustration|Unexpected photograph
You notice an amazing shadow.|Draw its outline|Photograph it
You write a short story.|Start with a person|Start with a place
You get a set of colorful pens.|Test every color|Choose two favorites
Which abstract artwork draws you in?|Repetition|Unusual contrast
You can decorate a small box.|Patterns|Tiny characters
You finish a handmade item.|Gift it|Keep it as a souvenir
# Learning and curiosity
You learn a surprising fact.|Tell a friend|Look up more details
Which lesson feels more memorable?|A practical example|A clear diagram
You see a word you don't know.|Guess from context|Look it up
You have ten minutes to learn something.|Read an article|Watch a demonstration
You find a museum exhibit with hidden clues.|Explore freely|Follow the guide
You try a new skill.|Practice basics|Attempt a small project
Someone teaches you a shortcut.|Use it immediately|Understand how it works
You notice an unfamiliar bird.|Identify it|Observe its movements
You have a riddle with two clues.|Start guessing|Ask for the third
Which science exhibit would you visit?|Space models|Optical illusions
You want to remember an idea.|Make a sketch|Write a note
You hear a different opinion.|Ask why|Think privately
You find a fun fact about the ocean.|Read another|Share the one fact
A workshop offers two activities.|Make a model|Solve a challenge
You have a new instrument to try.|Watch a tutorial|Explore the sounds
Which skill would you learn casually?|Origami|Photography
You get a puzzle wrong.|Understand the solution|Try a new question
Someone explains a complicated idea.|Request an example|Try explaining it back
You have a long wait at a station.|Read a topic guide|Think up a story
You discover an old map.|Study the details|Imagine the journey
# Travel and places
You visit a new city.|Walk around|Follow a route
You choose a day trip.|Hills|Coast
You arrive early at a train station.|Browse a shop|Find a quiet seat
You see a small street market.|Explore the stalls|Look for one favorite thing
You have room for one souvenir.|Local postcard|Small handmade object
You can pick a short holiday.|A busy city|A quiet town
You travel with a friend.|Plan together|Take turns choosing
Which view feels more peaceful?|Mountain valley|Open sea
You find an interesting side street.|Investigate|Continue on the planned route
You stay somewhere with a balcony.|Watch the view|Enjoy breakfast there
You are packing for two days.|Make a checklist|Pack as inspiration strikes
Your train window shows unfamiliar scenery.|Watch it|Sketch the landscape
You choose transport for a short trip.|Walk|Ride a bike
You have an extra hour in a new town.|Visit a garden|Browse a bookstore
You are visiting a famous landmark.|Take the classic photo|Find a different angle
A roadside cafe looks cozy.|Stop for a break|Keep going to the destination
You discover a quiet lake.|Sit by it|Walk around it
You can choose departure time.|Early morning|Late afternoon
At a hotel you choose.|View of the street|View of a courtyard
You return from a trip.|Unpack immediately|Rest first
# Organization
You want to plan a weekend.|Write a list|Choose one main idea
You have several small errands.|Group them together|Do whichever is nearby
Your desk has scattered papers.|Sort by subject|Sort by urgency
You have a new calendar.|Color-code it|Keep it simple
You receive a reminder for tomorrow.|Set a second reminder|Trust the first one
You clean out an old drawer.|Keep useful items|Keep meaningful items
You are choosing a backpack.|Many compartments|One roomy compartment
You plan an important day.|Prepare the night before|Prepare in the morning
Which to-do approach feels good?|Finish one task fully|Alternate between tasks
Your notes are messy.|Rewrite them|Highlight key parts
You have twenty books.|Sort by topic|Sort by size
You can choose a storage box.|Transparent|Opaque with a label
You need to make a small purchase.|Compare options|Choose a trusted option
Your afternoon plan changes.|Adjust the timeline|Choose a new priority
You have leftover decorations.|Store them neatly|Use them creatively
You can organize your photos by.|Date|Event
You are preparing a meal.|Set ingredients out first|Gather as needed
You want to remember an appointment.|Digital reminder|Written note
You have a free Sunday morning.|Prepare for the week|Leave it open
You achieve a long-term goal.|Mark it on a calendar|Celebrate with a favorite activity
# Style and design
You buy a new notebook.|Plain cover|Illustrated cover
Your favorite jacket comes in two shades.|Bold color|Soft color
You can design a room accent.|Wall print|Desk lamp
Which pattern feels more fun?|Dots|Stripes
You choose a mug.|Playful shape|Classic shape
You get new sneakers.|Colorful laces|Neutral laces
You customize a phone case.|Tiny stickers|A single graphic
Which room feature stands out?|Book nook|Window seat
You can add a pin to your bag.|Star|Leaf
You choose a festival outfit.|Comfortable classic|Something experimental
Which lettering catches your eye?|Rounded|Angular
You have a scarf with two sides.|Bright side out|Muted side out
You choose a keychain.|Tiny character|Simple geometric shape
You are designing a tote bag.|Small illustration|Big graphic
Which stationery looks nicer?|Colored paper|Cream paper
You choose a photo frame.|Square|Round
You can paint a shelf.|Warm shade|Cool shade
Which artwork would you hang?|Landscape|Abstract print
You choose a digital theme.|Playful|Minimal
You find a vintage accessory.|Keep its original look|Customize it
# Nature and weather
You hear rain at night.|Open the curtains|Stay cozy in bed
You choose a picnic view.|Under a tree|Near a pond
A rainbow appears after a storm.|Watch it|Take a photo
You see the first flowers of spring.|Take a closer look|Enjoy the view
The wind becomes pleasantly cool.|Go for a walk|Sit outside
You find an interesting leaf.|Observe its pattern|Sketch it
You can watch one natural event.|Meteor shower|Aurora
You are at a garden.|Follow the paths|Explore one corner closely
The sky turns orange.|Pause what I'm doing|Finish my task then look
Which season feels more comforting?|Spring|Autumn
You can plant something small.|Flowers|Herbs
You spot a butterfly.|Stand still|Watch from a distance
You visit a beach in winter.|Collect a small shell|Walk along the shore
You have a choice of morning view.|Mist over hills|Sunlight through trees
Which outdoor activity sounds relaxing?|Birdwatching|Cloud watching
You see an interesting rock pattern.|Photograph it|Examine it closely
Your plant grows a new leaf.|Take a photo|Quietly celebrate
You hear thunder in the distance.|Watch the clouds|Listen indoors
You can choose a nature-inspired color.|Moss green|Sky blue
Which outdoor sound feels calmer?|Leaves rustling|A trickling stream
# Humor
A friend makes a terrible pun.|Laugh anyway|Make a worse one
You see two matching stickers by chance.|Point it out|Secretly smile
Your joke falls flat.|Laugh at myself|Move on
Someone copies a funny expression.|Join in|Watch the chaos
Which comedy style works better for you?|Dry humor|Silly situations
You accidentally say two words backward.|Keep talking|Turn it into a joke
A meme perfectly describes your day.|Save it|Send it to a friend
You are choosing a funny nickname for a plant.|A pun|A random name
Someone shares an inside joke.|Add a new twist|Enjoy the original
Your favorite character has an awkward moment.|Relate deeply|Laugh loudly
Which short video makes you smile?|Unexpected ending|Cute animal moment
You invent a tiny mascot.|Goofy face|Serious face doing silly things
You make a humorous caption.|Short and sharp|Absurdly detailed
Your friend exaggerates a small story.|Play along|Ask what really happened
A joke has layers.|Laugh at the obvious part|Look for the hidden part
You find a hilarious old note.|Keep it|Read it aloud
Which game name sounds fun?|A clever pun|A nonsense word
Someone misreads a sign in a funny way.|Point it out|Let the moment pass
Your camera catches a funny pose.|Keep the candid|Take another photo
Which reaction feels more like you?|Quiet giggle|Big laugh
# Little comforts
You come home after a long day.|Change into comfy clothes|Make a warm drink
You want to unwind for ten minutes.|Sit quietly|Listen to a favorite song
You choose a cozy corner.|Soft chair|Floor cushion
You find a clean blanket.|Wrap up|Fold it neatly
You want to reset your mood.|Take a walk|Write a few lines
You have a quiet evening.|Watch something familiar|Read a little
Which small gift feels thoughtful?|A handwritten note|A favorite snack
You open a window on a nice day.|Let the breeze in|Sit beside it
You can choose a comforting smell.|Fresh laundry|Vanilla
Your morning feels rushed.|Slow down for a minute|Get organized quickly
You discover a soft hoodie.|Wear it now|Save it for cooler weather
You have a moment to yourself.|Make a doodle|Stretch
What makes a bedroom feel cozy?|Soft lighting|Fresh sheets
You want a break from scrolling.|Look outside|Make a paper craft
You finish a difficult task.|Take a short break|Enjoy a small treat
You feel a little bored.|Find a creative project|Rest without plans
Which tiny ritual feels comforting?|Morning tea|Evening journal
You hear a familiar song while resting.|Close my eyes|Sing quietly
A rainy afternoon opens up.|Read by a window|Watch a cozy film
You wake up feeling refreshed.|Enjoy breakfast slowly|Get straight into the day
# Imagination
You can own an imaginary tiny island.|Garden island|Library island
You discover a box that makes one sound.|Ocean waves|Wind chimes
You can design a magical doorway.|To a forest|To a cloud village
Your fictional pet can talk.|Ask it questions|Listen to its stories
You choose a house in a storybook.|Round cottage|Treehouse
You can carry one imaginary tool.|Self-filling sketchbook|Endless compass
You find a note from your future self.|Read it now|Save it for later
A tiny robot helps with hobbies.|Build together|Explore together
You can paint the moon for one night.|Mint|Lavender
You discover an invisible path.|Follow it|Mark the beginning
You create a fictional cafe.|Space theme|Enchanted garden
You can visit a world made of paper.|Folded mountains|Drawn cities
Your imaginary clock lets you.|Replay a moment|Pause a moment
You can shrink for an afternoon.|Explore a bookshelf|Explore a garden
Your dream room changes every day.|Choose a pattern|Let it surprise me
You find a magical pencil.|Sketch adventures|Draw new friends
You name a hidden planet.|A cozy name|A mysterious name
You can fly on a friendly creature.|Above forests|Above the sea
A cloud takes the shape of a door.|Imagine the other side|Draw the scene
You are designing a fantasy map.|Secret paths|Beautiful scenery
# Communication
Someone tells you an interesting story.|Ask a follow-up|Share a related story
You want to explain a new idea.|Start with the example|Start with the overview
You notice a friend is quieter than usual.|Offer a check-in|Give them space
Which compliment feels most meaningful?|Thoughtful choice|Creative effort
You send a thank-you message.|Keep it brief|Explain what it meant
You need to disagree politely.|Ask for their reasoning|Explain my view
You receive a thoughtful reply.|Respond with detail|Send a warm short note
You want to start a conversation.|Ask a playful question|Share a small observation
Your friend made a mistake in a puzzle.|Help gently|Let them figure it out
You can send a digital postcard.|A joke|A sincere message
A friend has exciting news.|Celebrate right away|Ask for every detail
Someone tells a story with a long setup.|Enjoy the suspense|Guess the ending
You have a suggestion for a group activity.|Offer it casually|Make a clear plan
You find the perfect word for a feeling.|Say it aloud|Write it in a note
Which conversation starter sounds better?|A childhood memory|A future adventure
You want to invite someone to a game.|Ask directly|Send a playful ticket
A friend is proud of a small achievement.|Give encouragement|Ask about their process
You receive a surprising answer.|Ask about it|Share your surprise
You need a little time alone.|Say it kindly|Suggest chatting later
You want to brighten a friend's day.|Send a cheerful drawing|Send a thoughtful question
# Time of day
You can choose a favorite time to read.|Early morning|Late evening
You wake before sunrise.|Watch the sky change|Go back to sleep
Lunch time arrives on a busy day.|Take a real break|Finish the current task
You have one extra hour at night.|Do something creative|Rest early
On a Sunday morning you prefer.|Slow start|Early walk
You get a mid-afternoon energy boost.|Tidy something|Try a fun activity
You can choose when to listen to music.|On the way out|On the way home
You have a free hour after breakfast.|Explore a hobby|Make a plan
The afternoon sun fills the room.|Open the blinds|Find a cooler corner
You feel most creative.|Before noon|After sunset
You remember a task late in the evening.|Set a reminder|Do it now
You can choose your ideal breakfast pace.|Quick and simple|Slow and relaxed
The weekend is nearly over.|Make one last plan|Enjoy a quiet evening
You have a quiet lunch break.|Read something|Watch the surroundings
You are finished earlier than expected.|Start another activity|Enjoy the extra time
You want a good end to the day.|Review little wins|Look forward to tomorrow
Which morning sound feels better?|Birdsong|Kettle boiling
You can have a regular afternoon ritual.|A snack|A short walk
You wake earlier on a holiday.|Make a special breakfast|Go see the sunrise
At sunset you prefer.|Look at the sky|Prepare a cozy evening
# Small decisions
You have two identical treats in different wrappers.|Pick the colorful one|Pick the simple one
You flip to the next page of a notebook.|Start at the top|Start in the middle
You can choose a seat at a circular table.|Near a friend|Near the view
You have two pencils that work equally well.|Choose the shorter one|Choose the longer one
You decide what music to play first.|A song I know|Something unexpected
You choose a bookmark for a new book.|A favorite design|A random one
You see two paths through a park.|Follow the winding one|Take the straight one
You can decorate a parcel.|Tape with patterns|A plain ribbon
You get a free sticker from a game.|Use it now|Save it for a special place
You choose a color for a note.|Yellow|Violet
You have two identical cups.|Choose by color|Choose whichever is nearer
You can start a little collection.|Postcards|Stickers
You choose a puzzle piece to place first.|An edge piece|A distinctive piece
You are choosing a small dessert.|Try a new flavor|Choose a nostalgic flavor
You can keep one photo from a trip.|People in the moment|Scenery
You arrange two pictures side by side.|Perfectly aligned|Slightly tilted
You have one empty page.|Make a list|Draw something
You choose a gift ribbon.|A bow|A simple knot
You can name a newly planted flower.|Something funny|Something sweet
You get a mystery envelope.|Open it carefully|Enjoy the suspense
# Friendship
Your friend remembers a tiny detail about you.|Feel touched|Make a playful remark
You and a friend choose identical snacks.|Celebrate the coincidence|Try another coincidence
A friend is learning something new.|Join them|Cheer them on
You want to celebrate a friend's little win.|Make a card|Send a message
Which friendship memory feels special?|An unexpected adventure|A quiet conversation
You have time for a short check-in.|Ask about their day|Share a funny moment
You and a friend both arrive early.|Explore nearby|Find a place to sit
You choose a shared activity.|Make something|Play a game
Your friend has a favorite old song.|Listen together|Ask why it matters
You have two tickets for a small event.|Invite a longtime friend|Invite someone new
A friend offers to help with a task.|Accept happily|Suggest working side by side
You choose a thoughtful small gift.|Something practical|Something sentimental
Your friend likes an opposite answer.|Ask what they see in it|Enjoy the difference
You reconnect after a long quiet spell.|Pick up naturally|Catch up on everything
You create a shared playlist.|Alternate songs|Pick a theme
You want to make a shared memory.|Take a photo|Write a little note
Your friend tries something challenging.|Encourage them|Offer to practice together
You choose an activity for a calm hangout.|Cafe conversation|Walk in a park
Which friendship tradition sounds fun?|A weekly puzzle|A monthly movie
A friend sends a surprise postcard.|Save it|Make one in return
# Future and hopes
You can learn something over a month.|A craft|A new recipe
You imagine an ideal weekend next year.|More adventures|More quiet time
You have a small personal goal.|Track tiny steps|Celebrate milestones
You write a note to your future self.|A hope|A memory
You can improve one everyday habit.|Morning routine|Evening routine
You imagine a lovely future workspace.|Big window|Cozy lighting
You can choose a spontaneous experience.|A day trip|A creative workshop
You have a wish for the coming week.|More energy|More peaceful moments
You want to make a tiny change today.|Move something around|Try something new
You can remember one thing from this month.|A funny moment|A warm conversation
You can choose a personal project.|Photo diary|Sketchbook
You imagine a future celebration.|A small gathering|An outing
You can take one habit into next month.|Daily reading|Daily walking
You want to learn about somewhere new.|Its food|Its architecture
You can give yourself a reward.|Time for a hobby|A new little item
You imagine next year's playlist.|Comfort favorites|New discoveries
You have an idea that feels difficult.|Start with one step|Plan it out
You choose a small challenge for tomorrow.|Something creative|Something logical
What feels like progress?|Feeling more confident|Finishing a small task
You create a time capsule.|A written memory|A tiny souvenir
# Experiences
You can try one new workshop.|Pottery|Printmaking
You choose a local event.|Art fair|Food festival
You find an open mic with friendly performers.|Listen|Try a short performance
You can spend an afternoon volunteering.|Garden project|Community art
You walk past an interesting exhibition.|Go inside|Note it for later
You can choose a creative class.|Ceramics|Calligraphy
You are invited to a picnic game.|Join the game|Cheer on friends
You see a pop-up bookstore.|Browse slowly|Look for a specific book
Which street performance catches your eye?|Music|Juggling
You decide to learn a dance.|Follow a routine|Make up steps
You can visit a craft market.|Explore all stalls|Choose one stall
You find a beautiful public mural.|Read about the artist|Enjoy the colors
You can choose a film screening.|Outdoor screening|Small indoor cinema
You receive a ticket for an exhibition.|Go with a friend|Enjoy it independently
You have a free day in your own neighborhood.|Discover a new cafe|Visit a familiar spot
You hear a street musician playing a favorite tune.|Stop and listen|Smile while walking
You choose a group outing.|Museum|Mini golf
You get to build a small model.|Paper architecture|Wooden sculpture
You attend a storytelling event.|Listen to every tale|Remember one favorite
You can experience a unique view.|Rooftop garden|Quiet riverside
# Memory and nostalgia
You find a childhood drawing.|Smile at the memory|Try drawing it again
You hear an old school bell sound.|Remember a moment|Think about the present
You discover a favorite childhood snack.|Buy it again|Enjoy the memory
You find a handwritten old note.|Read it slowly|Keep it tucked away
An old song reminds you of an afternoon.|Play it again|Tell someone about it
You see an old toy in a shop.|Remember playing with it|Look at its details
You can preserve one old item.|A photograph|A notebook
You revisit a favorite childhood game.|Play a round|Watch someone play
You hear a familiar smell from a bakery.|Think of home|Think of a favorite trip
You find a ticket from a past outing.|Put it in a scrapbook|Keep it in a box
You can revisit an old place.|School library|Childhood park
You discover a recording of an old celebration.|Watch it|Save it for a special day
You have a choice of old photos.|Candid moments|Posed portraits
You remember a funny school story.|Tell a friend|Laugh quietly
You can remake a childhood craft.|Paper boat|Friendship bracelet
An old movie appears on the TV.|Watch a little|Save it for later
You find a favorite old book.|Read the beginning|Open a random page
You want to collect memories from this year.|Make a collage|Maintain a diary
Which memory sticks more easily?|A sound|A picture
You see a souvenir from years ago.|Keep it in sight|Store it safely
# Work and study
You have a project with a creative brief.|Sketch ideas|Make an outline
An assignment feels big.|Break it into steps|Start with an easy section
You choose a place to concentrate.|Library corner|Desk at home
You need to brainstorm ideas.|Write everything down|Think quietly first
You finish a page of notes.|Review it|Take a small break
You have a deadline and some free time.|Start early|Use the time to rest
You learn best with.|A real example|A practice exercise
You want to focus for a short stretch.|Set a timer|Choose a tiny goal
You have two tasks of equal importance.|Choose the fun one|Choose the shorter one
You are making presentation slides.|Use illustrations|Keep them clean
You work with a classmate.|Divide the tasks|Work through them together
You have a new topic to explore.|Find the basics|Start with an interesting question
You finish your work a little early.|Double-check it|Enjoy the time
You find a clever study method.|Try it today|Save it for a future session
You prepare for a quiz.|Practice questions|Review notes
You have a difficult paragraph to read.|Read it slowly|Draw a diagram
You want a fresh start to a study session.|Clear the desk|Choose background music
Which type of project appeals?|Hands-on|Research-based
You have a small distraction.|Remove it|Work around it
You complete a learning milestone.|Record the achievement|Share the excitement
# Movement and outdoors
You have a sunny afternoon.|Take a walk|Ride a bicycle
You decide to stretch.|Follow a short routine|Stretch naturally
You choose a peaceful walking route.|Tree-lined road|Open field
You can play one casual outdoor game.|Badminton|Frisbee
You see a staircase with a great view.|Climb up|Take the easier route
You have a free morning to move.|Go for a gentle jog|Do a relaxed workout
You try a new outdoor hobby.|Skating|Nature photography
You can choose a walking companion.|A friend|A playlist
Which movement feels fun?|Dancing|Cycling
You visit a public park.|Follow the trail|Find a good sitting spot
You play a friendly match.|Focus on technique|Focus on enjoying it
You choose an outdoor snack break.|Sit in shade|Sit in sunshine
You have a choice of two walks.|Short scenic route|Longer familiar route
You discover a quiet courtyard.|Walk around|Take a seat
You see an open grassy space.|Play a small game|Have a picnic
You can choose simple evening movement.|A walk around the block|A short dance routine
You are packing for a walk.|Bring a camera|Bring a small notebook
You reach the top of a hill.|Enjoy the view|Take a photo
You choose a weekend activity.|A park visit|An easy bike ride
You finish a walk.|Stretch a little|Have a cool drink
`;

export function starterQuestions() {
  let topic = "";
  const rows: Array<{
    id: string;
    fingerprint: string;
    prompt: string;
    option_a: string;
    option_b: string;
    reserve: boolean;
    language: string;
    topic: string;
    concept_tokens: string[];
  }> = [];
  for (const line of content.trim().split(/\r?\n/)) {
    if (line.startsWith("# ")) {
      topic = line.slice(2);
      continue;
    }
    const [prompt, a, b] = line.split("|");
    if (
      !topic ||
      !prompt ||
      !a ||
      !b ||
      prompt.length > 80 ||
      a.length > 80 ||
      b.length > 80 ||
      a === b
    )
      throw Error("Invalid starter question: " + line);
    const question = { prompt, option_a: a, option_b: b };
    rows.push({
      id: "starter-" + String(rows.length + 1).padStart(3, "0"),
      fingerprint: promptFingerprint(prompt),
      ...question,
      language: "en",
      topic,
      reserve: (rows.length + 1) % 10 === 0,
      concept_tokens: searchConcepts(question),
    });
  }
  if (rows.length !== 500 || new Set(rows.map((q) => q.fingerprint)).size !== 500)
    throw Error("Starter library must contain 500 distinct prompts");
  return rows;
}
