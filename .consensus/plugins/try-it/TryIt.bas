Option Explicit

' A plugin to try plugins with.
'   - A rule: no plan is set to Finished while one of its threads is contested.
'   - A reaction: every state change, and every thread that comes to wait on a person, is noted in a file of the
'     project's folder. Reading and writing that file reach outside the script, so Consensus asks first.

Const LOG_FILE = "~plugin-log.md"


Function Plan_BeforeStateChange(Plan, FromState, ToState, By)
    If ToState = "Finished" And Plan.Contested > 0 Then
        Plan_BeforeStateChange = Plan.Title & " has " & Plan.Contested & " contested thread(s). Settle them before it is Finished."
    End If
End Function


Sub Plan_StateChanged(Plan, FromState, ToState, By)
    Note Plan.Title & ": " & FromState & " to " & ToState & ", by " & By
End Sub


Sub Thread_WaitingOnPerson(Plan, Thread, Person)
    Note Plan.Title & ": a thread waits on " & Person & ", after " & Thread.LastBy
End Sub


' One more line at the end of the log. A log that is not there yet is begun; a log that may not be read is left alone.
Sub Note(Entry)
    Dim Text
    On Error Resume Next
    Text = Files.Read(LOG_FILE)
    If Err.Number = 53 Then
        Text = "# Plugin log" & vbCrLf & vbCrLf
    ElseIf Err.Number <> 0 Then
        Debug.Print "the log was not read: " & Err.Description
        Exit Sub
    End If
    On Error GoTo 0
    Files.Write LOG_FILE, Text & "- " & Now & " " & Entry & vbCrLf
End Sub
