'use strict';

// Guide - the guide an agent session is served, and the route that serves the instructions (plan The Model as a
// Package, Step 2: what reads a file of Consensus by its place, and what answers a request, is outside the model).
// The guide is a file of the repository (.guides/build-with-consensus.md; the Sidecar app serves its own,
// .guides/build-with-sidecar.md), read on each request so an edit shows at once. The text of the instructions is the
// model's to make (model/Instructions.js, Make): the guide with a This server section put first.
//
//   Guide( Path? ) -> the guide's text; Path another guide than GUIDE_PATH; throws when the file is missing
//   Attach( App, { Settings, Project?, People?, Guide?, Added? } ): GET /instructions; Guide the guide's path,
//     GUIDE_PATH when none; Added an async function that answers the text Make takes as Added, asked at each request
//   ReportStyle() -> the stylesheet of the report's page (public/css/report.css), read once
//   GUIDE_PATH, SIDECAR_GUIDE_PATH

const PATH = require( 'path' );
const FS = require( 'fs' );
const INSTRUCTIONS = require( './model/Instructions.js' );

const GUIDE_PATH = PATH.join( __dirname, '..', '.guides', 'build-with-consensus.md' );
const SIDECAR_GUIDE_PATH = PATH.join( __dirname, '..', '.guides', 'build-with-sidecar.md' );
const REPORT_STYLE_PATH = PATH.join( __dirname, '..', 'public', 'css', 'report.css' );

let style_cache = null;


//---------------------------------------------------------------------
// Guide( Path? ): the guide's text, read each time.

async function Guide( Path )
{
	return await FS.promises.readFile( Path || GUIDE_PATH, 'utf8' );
}


//---------------------------------------------------------------------
// ReportStyle(): the report's stylesheet, which the report's page carries inside it.

function ReportStyle()
{
	if ( style_cache === null )
	{
		style_cache = FS.readFileSync( REPORT_STYLE_PATH, 'utf8' );
	}
	return style_cache;
}


//---------------------------------------------------------------------
// Attach: the route.

function Attach( App, Options )
{
	App.get( '/instructions', async function ( request, response )
	{
		let guide = null;
		let path = Options.Guide || GUIDE_PATH;
		try
		{
			guide = await Guide( path );
		}
		catch ( error )
		{
			return response.status( 500 ).type( 'text/plain' ).send( 'the guide is missing: ' + path + '\n' );
		}
		let base = request.protocol + '://' + request.get( 'host' );
		let added = '';
		try
		{
			added = Options.Added ? await Options.Added() : '';
		}
		catch ( error )
		{
			// what could not be added is left out: the instructions are served all the same
		}
		response.type( 'text/plain; charset=utf-8' ).send( INSTRUCTIONS.Make( Options.Settings, base, guide, null, Options.Project || null, !!Options.People, added ) );
	} );
}


module.exports = {
	Guide: Guide,
	ReportStyle: ReportStyle,
	Attach: Attach,
	GUIDE_PATH: GUIDE_PATH,
	SIDECAR_GUIDE_PATH: SIDECAR_GUIDE_PATH,
};
