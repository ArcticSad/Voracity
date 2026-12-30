// What a rival mind says, and when. One is chosen by the battle's seed, so a battle is always told the same way.
//   arrive  as you wake        blood  the first of its bodies dies     titan  your first great creature hatches
//   omenLost / omenWon  you took an Omen / it did     yours / theirs  whose Heart is in its throes
//   late    the Quickening     dead   its last words                   won    over your body
export const VOICES = {
  rot: {
    arrive: ['We were soil before you were hungry. Come, lie down.', 'Oh, good. Somebody new to come apart with.', 'The Concord welcomes you. It welcomes everyone, in the end.'],
    blood: ['One of us has gone to be many. Thank you.', 'He was nearly ripe. You are very kind.'],
    titan: ['So large. Think how long it will feed us.', 'You have grown us a banquet. It walks!'],
    omenLost: ['Take it. We will have it back when we have you.', 'Keep it warm for us.'],
    omenWon: ['The ground knows its own.', 'It fell to us. Everything does.'],
    theirs: ['The Heart is splitting. This is how we have children.', 'You have opened us. Now see what was inside.'],
    yours: ['There. Soft, isn\'t it? Let it be soft.', 'Your Heart is trying to say a word we know.'],
    late: ['Do you smell that? The world has started without us.', 'It will not be long. It never is.'],
    dead: ['Plant something.', 'Ah. So this is what it is like to be the ground.', 'We return. That was always the arrangement.'],
    won: ['Rest now. You will be so many things.', 'The Concord is one voice larger.'],
  },
  glass: {
    arrive: ['I have been watching you for some time. You move your lips when you think.', 'Do stay where the light is. It helps.', 'You are smaller than you looked from above.'],
    blood: ['A scratch. I shall look at it later.', 'That one was flawed. You have saved me the trouble.'],
    titan: ['How vulgar. How very large.', 'I can see it from here. I could see it from anywhere.'],
    omenLost: ['Have it. I have already seen how it ends.', 'You ran for that. I noticed you running.'],
    omenWon: ['I saw it first.', 'It came to the one who was not shouting.'],
    theirs: ['You have cracked it. Do you know what comes out of cracked glass?', 'Every piece of me is sharp. Observe.'],
    yours: ['I can see right through you now. There is a red thing, beating.', 'Hold still. This part is delicate.'],
    late: ['The sun is lower. The shadows make you easier to count.', 'Let us be quick. I dislike dust.'],
    dead: ['I did not see', 'So that is the other side of it.', 'Look at all the pieces. Look how they shine.'],
    won: ['As observed.', 'I will keep one of your eyes. For company.'],
  },
  pale: {
    arrive: ['We have been hit by mountains. Begin.', 'Another shore.', 'We come in. We do not go out.'],
    blood: ['One wave broke. There are others.', 'We felt that. We have felt worse.'],
    titan: ['It is tall. The sea was not impressed by tall things.', 'Good. We were growing bored of standing.'],
    omenLost: ['Take the shells. We are the water.', 'You are fast. Fast things tire.'],
    omenWon: ['The tide brought it in.', 'Ours. We were already standing here.'],
    theirs: ['The shell is cracked. Now you meet what the shell was for.', 'Deeper water. Come in, then.'],
    yours: ['Your walls are sand. We are sorry about it.', 'Listen. That is the sound of us arriving.'],
    late: ['We can wait. The ground cannot.', 'High water.'],
    dead: ['Even the tide', 'Low water, at last. It is quiet.', 'Nothing broke us. We put it down.'],
    won: ['The beach is flat again.', 'We hardly felt you. We will remember you anyway.'],
  },
  errant: {
    arrive: ['Hello. Hallo. Hollow. One of those is right.', 'We were going to be you. Something slipped.', 'Do not get used to us. We have not.'],
    blood: ['That one was a first draft.', 'Gone. Good. We had stopped liking him.'],
    titan: ['Did you mean to make it that big? We never mean to.', 'Oh, we like that one. May we get it wrong?'],
    omenLost: ['Keep it. We already have three, and none of them work.', 'You read it aloud. How brave. How dull.'],
    omenWon: ['Ours now. We will spell it differently.', 'We have eaten the sign, and part of the post.'],
    theirs: ['The Heart skipped a letter. Look what fell out.', 'Something is being born, and it does not know what.'],
    yours: ['Your Heart has a typing error in it. It is us.', 'There. Now you are changing too.'],
    late: ['The copies are getting faint. Hurry.', 'We are running out of ways to be wrong.'],
    dead: ['Again, but', 'We would have been so many other things.', 'End of. End of. End of.'],
    won: ['You were correct in every respect. Look where it got you.', 'We will copy you out. Mostly.'],
  },
  hunger: {
    arrive: ['I ate this world once. I left you as a seed. Let me see what I grew.', 'Child. You have come all this way to be finished.'],
    blood: ['You bite like I did.', 'Good. Chew properly.'],
    titan: ['I remember that shape. I dreamed it, before there was anyone to be it.', 'There. Now you are nearly a meal.'],
    omenLost: ['Take it. It was mine, as your hands were mine.', 'Greedy. I am proud.'],
    omenWon: ['I called and it came. You used to come when I called.', 'Mine. As it was the first time.'],
    theirs: ['You are inside my mouth, little one, and you are pulling teeth.', 'Yes. There. Under that is what I am.'],
    yours: ['I know this heart. I made it out of a spare.', 'Come home.'],
    late: ['The sky is folding. I did that last time, too.', 'We have been at this table for so long.'],
    dead: ['Now you are the first. Look how empty it is. Look how hungry you are.', 'Finish it. Leave nothing. That is all I ever taught you.'],
    won: ['Back into me. We will try again.', 'Almost. The next one of you may be the one.'],
  },
};
const ORDER = Object.keys(VOICES.rot);
/** The line a rival speaks at a moment of the battle with this seed. */
export const lineOf = (rival, moment, seed = 0) => { const l = VOICES[rival]?.[moment]; return l ? l[((seed >>> 0) + ORDER.indexOf(moment) * 7) % l.length] : ''; };
