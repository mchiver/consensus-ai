'use strict';

// Refusal - what a member of the model throws when it will not do what was asked (plan The Model's Objects,
// Step 1). Status is the model's number of refusal (400 what was handed is wrong, 403 that participant may not,
// 404 there is no such thing, 409 a rule or a listener refused it, or the thing changed); the API answers with the
// same number. Error is the sentence a person is shown, Extra more fields for the answer ({ Revision }, { Plugin } ...).
//
//   Refusal( Status, Message, Extra? )   the error: { Status, Error, Extra }
//   IsRefusal( error )
//   Refuse( Status, Message, Extra? )    throws one

class Refusal extends Error
{
	constructor( Status, Message, Extra )
	{
		super( Message );
		this.Status = Status;
		this.Error = Message;
		this.Extra = Extra || null;
	}
}


function IsRefusal( error )
{
	return error instanceof Refusal;
}


function Refuse( Status, Message, Extra )
{
	throw new Refusal( Status, Message, Extra );
}


module.exports = {
	Refusal: Refusal,
	IsRefusal: IsRefusal,
	Refuse: Refuse,
};
