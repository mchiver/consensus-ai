'use strict';

// index - the way in to the object model of Consensus (plan The Model as a Package, Step 2). A program requires this
// one file. The folder it sits in requires nothing of Consensus outside itself and reads no file by its place
// (test/ModelBoundary.test.js holds it to that): what is outside is handed to Model when the model is made.
//
//   Model( { Store, Settings, ... } ) -> the model (Model.js says what it is handed and what it answers)
//   Refusal                       what a member throws: { Refusal, IsRefusal, Refuse } (Refusal.js)
//   Events                        the model's events: { EVERY, Events } (Events.js); a model's own are its Events,
//                                 and the names it raises its Names
//   The model's own rules, each a file of the folder, for a program that needs one by itself:
//     Rules, Anchors, Tree, Roles, Participants, Interaction, Report, ProjectPort, Ids, Llms, Tasks, View,
//     Instructions

const MODEL = require( './Model.js' );


module.exports = {
	Model: MODEL.Model,
	Refusal: require( './Refusal.js' ),
	Events: require( './Events.js' ),
	Rules: require( './Rules.js' ),
	Anchors: require( './Anchors.js' ),
	Tree: require( './Tree.js' ),
	Roles: require( './Roles.js' ),
	Participants: require( './Participants.js' ),
	Interaction: require( './Interaction.js' ),
	Report: require( './Report.js' ),
	ProjectPort: require( './ProjectPort.js' ),
	Ids: require( './Ids.js' ),
	Llms: require( './Llms.js' ),
	Tasks: require( './Tasks.js' ),
	View: require( './View.js' ),
	Instructions: require( './Instructions.js' ),
};
