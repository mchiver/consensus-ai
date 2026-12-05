'use strict';

// Interaction - the parameters of interaction (plan Parameters of Interaction, Step 1): how a person and an agent work
// together, as options a person picks from a short list, each with the sentence it puts into an agent's instructions.
// They are of two kinds, and this component knows what they are and what each tells an agent, not where they are kept:
//
//   the switches      a project's (project.json's Interaction): how the project is talked about
//   the Personality   a plan's (content.json's Personality): Discretion and Pushback, changed at any time
//
// A missing value is its default.
//
//   Clean( Given ) -> { Interaction, Problems }             the switches given, checked; an unknown one is a problem
//   Merge( Interaction, Given ) -> { Interaction, Problems }   the given switches over those kept; null clears one
//   Filled( Interaction ) -> every switch, a missing one at its default
//   Lines( Interaction ) -> the text an agent is told about a project: one short paragraph for each switch
//
//   CleanPersonality( Given ) -> { Personality, Problems }
//   MergePersonality( Personality, Given ) -> { Personality, Problems }
//   FilledPersonality( Personality ) -> { Discretion, Pushback }, a missing one at its default
//   PersonalityLines( Personality ) -> the text an agent is told about a plan: one paragraph for each choice
//
//   Shape() -> { Switches: [ { Name, Label, Help, Default } ],
//                Choices: [ { Name, Label, Help, Default, Positions: [ { Value, Label, Help } ] } ] }   for a form

const OBJECTION = 'object in place of applying: reply with Objection true, saying what you hold to be wrong, what you would do instead, and what would change your mind. Your user then answers in words';
const NO_PREFERENCE = ' A No preference pressed after an objection stands: apply your recommendation and say no more.';

const SWITCHES = [
	{
		Name: 'Departures',
		Label: 'Departure threads',
		Help: 'Each departure of a build from its plan is a thread of its own, applied as a change to the plan\'s text.',
		Default: true,
		On: 'Departure threads are on. For each departure of a build from its plan\'s text, post one contested thread anchored at the passage the build departs from: what the plan says, what was built, why, and the exact wording the passage should have. A rule the build added that the plan is silent on is a departure too, anchored at the nearest passage. The build log lists the departures by their passages and carries none of their argument. A resolved departure is applied as a change to the text, so the plan comes to describe what was built. The build is accepted when the build log and every departure thread are resolved; nothing is committed before that.',
		Off: 'Departure threads are off. List each departure of a build from its plan in the build log: what the plan says, what was built, and why.',
	},
	{
		Name: 'Structure',
		Label: 'Structure report',
		Help: 'Each build log reports which files grew, what was written twice, and where a component could be cut out.',
		Default: true,
		On: 'The Structure report is on. Each build log carries a part named Structure, plain facts for your user\'s judgement: which files grew most and to what size, what was written more than once, and where a component could be cut out. Report these and do not act on them.',
		Off: 'The Structure report is off. A build log carries no Structure part.',
	},
	{
		Name: 'Changes',
		Label: 'Change log',
		Help: 'Every change to the project gets an entry in the Changes document: a plan\'s build, and work with no plan.',
		Default: true,
		On: 'The change log is on. After every piece of work that changes the project, a plan\'s build and work with no plan alike, add one entry at the top of the document named Changes in the project\'s Context folder, making the document when it is first needed: the date, what was changed and where, why, how it was checked, and which model did it. For a plan\'s build the entry is short and names the plan, which holds the detail. An entry is a record: it opens no thread and waits on no one. The Readme says what is true today and is not a log: record a change in Changes, and in the Readme change only the facts it made untrue.',
		Off: 'The change log is off. No Changes document is kept: a plan\'s build is recorded in its build log alone, and work with no plan is not recorded in Consensus.',
	},
];

const CHOICES = [
	{
		Name: 'Discretion',
		Label: 'Discretion',
		Help: 'How much the agent settles on its own.',
		Default: 'partner',
		Positions: [
			{
				Value: 'assistant',
				Label: 'Assistant',
				Help: 'The agent writes the code. Every other decision is a thread.',
				Line: 'Discretion is Assistant. You write the code. Every other decision is a thread: put it to your user before you act on it, and give a draft no Decided by the agent section.',
			},
			{
				Value: 'partner',
				Label: 'Partner',
				Help: 'The user\'s matters and anything of structure are threads; the rest the agent settles and lists.',
				Line: 'Discretion is Partner. Your user\'s matters and anything of structure (a new component, a new dependency, a change to an interface or a stored format, a file that has come to do two jobs) are threads. What lies inside one component you settle yourself and list, one line each in plain words, under Decided by the agent.',
			},
			{
				Value: 'autonomous',
				Label: 'Autonomous',
				Help: 'Only the purpose, what a person sees and does, and what leaves the machine are threads.',
				Line: 'Discretion is Autonomous. Three things alone are threads: what the work is for, what a person using it sees and does, and anything that reaches outside the machine. The rest, structure included, you settle yourself and list under Decided by the agent.',
			},
		],
	},
	{
		Name: 'Pushback',
		Label: 'Pushback',
		Help: 'When the agent objects to a resolve.',
		Default: 'haste',
		Positions: [
			{
				Value: 'none',
				Label: 'None',
				Help: 'The agent applies what was resolved and says where it disagrees.',
				Line: 'Pushback is None. Apply what your user resolved, and say in the Outcome where you disagree. Do not object.',
			},
			{
				Value: 'disagreement',
				Label: 'Disagreement',
				Help: 'The agent objects once when it still holds the outcome to be a mistake.',
				Line: 'Pushback is Disagreement. When, having read your user\'s answer, you still hold the outcome to be a mistake on a matter of medium or large weight, ' + OBJECTION + '; apply what they answer, say in the Outcome whether it persuaded you, and do not object twice on one thread.' + NO_PREFERENCE,
			},
			{
				Value: 'haste',
				Label: 'Disagreement and haste',
				Help: 'As Disagreement, and the agent asks "are you sure" when a weighty matter is resolved with no reply.',
				Line: 'Pushback is Disagreement and haste. When, having read your user\'s answer, you still hold the outcome to be a mistake on a matter of medium or large weight, ' + OBJECTION + '; apply what they answer, say in the Outcome whether it persuaded you, and do not object twice on one thread. Ask "are you sure" in the same way when a matter of medium or large weight is resolved with no reply, and give your justification: why this decision deserves a second look.' + NO_PREFERENCE,
			},
			{
				Value: 'debate',
				Label: 'Debate',
				Help: 'As Disagreement and haste, round for round until a true agreement is reached.',
				Line: 'Pushback is Debate. When, having read your user\'s answer, you still hold the outcome to be a mistake on a matter of medium or large weight, or such a matter is resolved with no reply, ' + OBJECTION + '. There is no limit of one objection: object again, each time to the defense last given, for as long as you still hold the outcome to be a mistake. Say plainly when you have come to agree, and never keep objecting for the sake of the round; applying the thread is your agreement.' + NO_PREFERENCE,
			},
		],
	},
];


//---------------------------------------------------------------------
// The definitions by name.

function switch_named( name )
{
	return SWITCHES.find( function ( item ) { return item.Name === name; } ) || null;
}


function choice_named( name )
{
	return CHOICES.find( function ( item ) { return item.Name === name; } ) || null;
}


function position_of( choice, value )
{
	return choice.Positions.find( function ( position ) { return position.Value === value; } ) || null;
}


function object_of( given )
{
	return ( given && typeof given === 'object' && !Array.isArray( given ) ) ? given : {};
}


//---------------------------------------------------------------------
// The switches.

function Clean( Given )
{
	let given = object_of( Given );
	let interaction = {};
	let problems = [];
	for ( let name of Object.keys( given ) )
	{
		if ( !switch_named( name ) )
		{
			problems.push( 'Interaction has no switch ' + name );
			continue;
		}
		if ( typeof given[ name ] !== 'boolean' )
		{
			problems.push( name + ' must be true or false' );
			continue;
		}
		interaction[ name ] = given[ name ];
	}
	return { Interaction: interaction, Problems: problems };
}


function Merge( Interaction, Given )
{
	let given = object_of( Given );
	let kept = Clean( Interaction ).Interaction;
	let changes = {};
	for ( let name of Object.keys( given ) )
	{
		if ( given[ name ] === null && switch_named( name ) )
		{
			delete kept[ name ];
			continue;
		}
		changes[ name ] = given[ name ];
	}
	let clean = Clean( changes );
	return { Interaction: Object.assign( kept, clean.Interaction ), Problems: clean.Problems };
}


function Filled( Interaction )
{
	let kept = Clean( Interaction ).Interaction;
	let filled = {};
	for ( let item of SWITCHES )
	{
		filled[ item.Name ] = ( kept[ item.Name ] === undefined ) ? item.Default : kept[ item.Name ];
	}
	return filled;
}


function Lines( Interaction )
{
	let filled = Filled( Interaction );
	let lines = SWITCHES.map( function ( item )
	{
		return filled[ item.Name ] ? item.On : item.Off;
	} );
	return lines.join( '\n\n' );
}


//---------------------------------------------------------------------
// The Personality of a plan.

function CleanPersonality( Given )
{
	let given = object_of( Given );
	let personality = {};
	let problems = [];
	for ( let name of Object.keys( given ) )
	{
		let choice = choice_named( name );
		if ( !choice )
		{
			problems.push( 'a Personality has no ' + name );
			continue;
		}
		if ( !position_of( choice, given[ name ] ) )
		{
			let values = choice.Positions.map( function ( position ) { return position.Value; } );
			problems.push( name + ' must be one of ' + values.join( ', ' ) );
			continue;
		}
		personality[ name ] = given[ name ];
	}
	return { Personality: personality, Problems: problems };
}


function MergePersonality( Personality, Given )
{
	let given = object_of( Given );
	let kept = CleanPersonality( Personality ).Personality;
	let changes = {};
	for ( let name of Object.keys( given ) )
	{
		if ( given[ name ] === null && choice_named( name ) )
		{
			delete kept[ name ];
			continue;
		}
		changes[ name ] = given[ name ];
	}
	let clean = CleanPersonality( changes );
	return { Personality: Object.assign( kept, clean.Personality ), Problems: clean.Problems };
}


function FilledPersonality( Personality )
{
	let kept = CleanPersonality( Personality ).Personality;
	let filled = {};
	for ( let choice of CHOICES )
	{
		filled[ choice.Name ] = ( kept[ choice.Name ] === undefined ) ? choice.Default : kept[ choice.Name ];
	}
	return filled;
}


function PersonalityLines( Personality )
{
	let filled = FilledPersonality( Personality );
	let lines = CHOICES.map( function ( choice )
	{
		return position_of( choice, filled[ choice.Name ] ).Line;
	} );
	return lines.join( '\n\n' );
}


//---------------------------------------------------------------------
// The fields for a form: no instruction text, which the page has no use for.

function Shape()
{
	let switches = SWITCHES.map( function ( item )
	{
		return { Name: item.Name, Label: item.Label, Help: item.Help, Default: item.Default };
	} );
	let choices = CHOICES.map( function ( choice )
	{
		let positions = choice.Positions.map( function ( position )
		{
			return { Value: position.Value, Label: position.Label, Help: position.Help };
		} );
		return { Name: choice.Name, Label: choice.Label, Help: choice.Help, Default: choice.Default, Positions: positions };
	} );
	return { Switches: switches, Choices: choices };
}


module.exports = {
	Clean: Clean,
	Merge: Merge,
	Filled: Filled,
	Lines: Lines,
	CleanPersonality: CleanPersonality,
	MergePersonality: MergePersonality,
	FilledPersonality: FilledPersonality,
	PersonalityLines: PersonalityLines,
	Shape: Shape,
};
