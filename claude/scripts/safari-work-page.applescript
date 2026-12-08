on isWorkPage(tabUrl)
	set workPageUrl to "http://localhost:4990/"
	return tabUrl is workPageUrl or tabUrl starts with (workPageUrl & "#") or tabUrl starts with (workPageUrl & "?")
end isWorkPage

on run
	tell application "Safari"
		activate
		repeat 30 times
			if (count of windows) > 0 then exit repeat
			delay 0.1
		end repeat
		if (count of windows) = 0 then make new document
		repeat with safariWindow in windows
			try
				set windowTabs to tabs of safariWindow
			on error
				set windowTabs to {}
			end try
			repeat with windowTab in windowTabs
				set tabUrl to URL of windowTab
				if tabUrl is missing value then set tabUrl to ""
				if my isWorkPage(tabUrl) then
					set current tab of safariWindow to contents of windowTab
					set miniaturized of safariWindow to false
					set index of safariWindow to 1
					return "showed the work page's open tab"
				end if
			end repeat
		end repeat
		set frontWindow to front window
		set miniaturized of frontWindow to false
		if (count of tabs of frontWindow) = 1 then
			set onlyUrl to URL of tab 1 of frontWindow
			if onlyUrl is missing value then set onlyUrl to ""
			if onlyUrl is "" or onlyUrl starts with "favorites:" or onlyUrl starts with "about:" then
				set URL of tab 1 of frontWindow to "http://localhost:4990/"
				return "opened the work page in the blank tab"
			end if
		end if
		tell frontWindow to set newTab to make new tab at end of tabs with properties {URL:"http://localhost:4990/"}
		set current tab of frontWindow to newTab
		return "opened the work page in a new tab"
	end tell
end run
